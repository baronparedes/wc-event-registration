import { tool } from 'ai';
import { z } from 'chat-zod';

import { parseIsoDate } from './timeframes.ts';
import type { ToolContext } from './types.ts';

export function createGetEventsTool({ client, requestId }: ToolContext) {
  const schema = z.object({
    status: z.enum(['open', 'closed', 'all']).default('all').describe('Filter by mode'),
    timeframe: z.enum(['upcoming', 'past', 'all']).default('all').describe('Directional filter'),
    targetStartDate: z.string().optional().describe('Start date (YYYY-MM-DD)'),
    targetEndDate: z.string().optional().describe('End date (YYYY-MM-DD)'),
    search: z.string().optional().describe('Search keyword in title'),
    limit: z.number().int().min(1).max(25).default(10).describe('Max events'),
  });

  return tool({
    description: 'Retrieve events with schedule, registration counts, and admin URLs.',
    inputSchema: schema,
    execute: async ({
      status,
      timeframe = 'all',
      targetStartDate,
      targetEndDate,
      search,
      limit,
    }) => {
      const startDate = parseIsoDate(targetStartDate);
      const endDate = parseIsoDate(targetEndDate);
      const hasDateRange = startDate !== null || endDate !== null;

      console.log('[chat:tool:getEvents] Executing', {
        status,
        timeframe,
        targetStartDate,
        targetEndDate,
        hasDateRange,
        search,
        limit,
        requestId,
      });

      const nowIso = new Date().toISOString();
      let query = client
        .from('events')
        .select(
          'id, title, slug, description, starts_at, ends_at, registration_opens_at, registration_closes_at, status, registration_mode, location',
        );

      if (hasDateRange) {
        // Precise date-range mode — filter on starts_at directly
        if (startDate) {
          const startIso = new Date(
            startDate.getFullYear(),
            startDate.getMonth(),
            startDate.getDate(),
            0,
            0,
            0,
          ).toISOString();
          query = query.gte('starts_at', startIso);
        }
        if (endDate) {
          const endIso = new Date(
            endDate.getFullYear(),
            endDate.getMonth(),
            endDate.getDate(),
            23,
            59,
            59,
          ).toISOString();
          query = query.lte('starts_at', endIso);
        }
        query = query.order('starts_at', { ascending: true, nullsFirst: false });
      } else if (timeframe === 'upcoming') {
        query = query.or(`ends_at.gte.${nowIso},starts_at.gte.${nowIso}`);
        query = query.order('starts_at', { ascending: true, nullsFirst: false });
      } else if (timeframe === 'past') {
        query = query.or(`ends_at.lt.${nowIso},and(ends_at.is.null,starts_at.lt.${nowIso})`);
        query = query.order('starts_at', { ascending: false, nullsFirst: false });
      } else {
        query = query.order('starts_at', { ascending: false, nullsFirst: false });
      }

      if (status === 'open') {
        query = query.eq('registration_mode', 'open');
      } else if (status === 'closed') {
        query = query.eq('registration_mode', 'closed');
      }

      const effectiveSearch = search?.trim();
      if (effectiveSearch) {
        query = query.ilike('title', `%${effectiveSearch}%`);
      }

      query = query.limit(limit);

      const { data, error } = await query;
      if (error) {
        console.error('[chat:tool:getEvents] Query error', error);
        return { error: error.message };
      }

      // Batch-fetch active member and public registration counts across all returned events (2 queries total, avoiding N+1)
      const eventIds = (data ?? []).map((event) => event.id);
      const memberCounts = new Map<string, number>();
      const publicCounts = new Map<string, number>();

      if (eventIds.length > 0) {
        try {
          const [memberRowsRes, publicRowsRes] = await Promise.all([
            client
              .from('registrations')
              .select('event_id')
              .in('event_id', eventIds)
              .neq('status', 'cancelled'),
            client
              .from('public_registrations')
              .select('event_id')
              .in('event_id', eventIds)
              .neq('status', 'cancelled'),
          ]);

          if (memberRowsRes.error) {
            console.warn('[chat:tool:getEvents] Failed to batch-fetch member registration counts', {
              error: memberRowsRes.error,
            });
          } else {
            for (const row of memberRowsRes.data ?? []) {
              if (row.event_id) {
                memberCounts.set(row.event_id, (memberCounts.get(row.event_id) ?? 0) + 1);
              }
            }
          }

          if (publicRowsRes.error) {
            console.warn('[chat:tool:getEvents] Failed to batch-fetch public registration counts', {
              error: publicRowsRes.error,
            });
          } else {
            for (const row of publicRowsRes.data ?? []) {
              if (row.event_id) {
                publicCounts.set(row.event_id, (publicCounts.get(row.event_id) ?? 0) + 1);
              }
            }
          }
        } catch (err) {
          console.warn('[chat:tool:getEvents] Failed to batch-fetch registration counts', {
            error: err,
          });
        }
      }

      const nowMs = Date.now();
      const enrichedEvents = (data ?? []).map((event) => {
        const startsAtMs = event.starts_at ? Date.parse(event.starts_at) : null;
        const endsAtMs = event.ends_at ? Date.parse(event.ends_at) : null;
        const referenceEnd = endsAtMs ?? startsAtMs;

        let time_status: 'upcoming' | 'ongoing' | 'past' | 'unscheduled' = 'unscheduled';
        if (referenceEnd !== null) {
          if (referenceEnd < nowMs) {
            time_status = 'past';
          } else if (startsAtMs !== null && startsAtMs <= nowMs) {
            time_status = 'ongoing';
          } else {
            time_status = 'upcoming';
          }
        }

        const member_registrations = memberCounts.get(event.id) ?? 0;
        const public_registrations = publicCounts.get(event.id) ?? 0;
        const total_registrations = member_registrations + public_registrations;

        let description: string | null = null;
        if (event.description) {
          description =
            event.description.length > 160
              ? event.description.slice(0, 160) + '...'
              : event.description;
        }

        return {
          ...event,
          description,
          time_status,
          member_registrations,
          public_registrations,
          total_registrations,
          admin_url: `/admin/events/${event.id}`,
          public_url: event.slug ? `/events/${event.slug}/register` : null,
        };
      });

      // In date-range mode we trust the DB filter; in timeframe mode apply a secondary guard
      let finalEvents = enrichedEvents;
      if (!hasDateRange) {
        if (timeframe === 'upcoming') {
          finalEvents = enrichedEvents.filter(
            (e) => e.time_status === 'upcoming' || e.time_status === 'ongoing',
          );
        } else if (timeframe === 'past') {
          finalEvents = enrichedEvents.filter((e) => e.time_status === 'past');
        }
      }

      console.log('[chat:tool:getEvents] Fetched events:', {
        count: finalEvents.length,
        timeframe,
        hasDateRange,
        targetStartDate,
        targetEndDate,
        effectiveSearch,
        events: finalEvents.map((e) => ({
          title: e.title,
          starts_at: e.starts_at,
          time_status: e.time_status,
          member_registrations: e.member_registrations,
          public_registrations: e.public_registrations,
          total_registrations: e.total_registrations,
          admin_url: e.admin_url,
        })),
      });

      return { events: finalEvents };
    },
  });
}
