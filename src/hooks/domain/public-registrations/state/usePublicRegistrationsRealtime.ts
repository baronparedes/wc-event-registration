import { useEffect } from 'react';

import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

import type {
  PublicRegistrationRealtimeEvent,
  PublicRegistrationRealtimeEventType,
} from '@/lib/domain/public-registrations/types';
import { supabase } from '@/lib/infrastructure';

type PublicRegistrationRow = {
  id?: unknown;
  event_id?: unknown;
  email?: unknown;
  status?: unknown;
  updated_at?: unknown;
};

export type UsePublicRegistrationsRealtimeOptions = {
  onRegistrationChange: (event: PublicRegistrationRealtimeEvent) => void;
  enabled?: boolean;
};

function isEventType(value: string): value is PublicRegistrationRealtimeEventType {
  return value === 'INSERT' || value === 'UPDATE' || value === 'DELETE';
}

function toPublicRegistrationEvent(
  payload: RealtimePostgresChangesPayload<PublicRegistrationRow>,
): PublicRegistrationRealtimeEvent | null {
  if (!isEventType(payload.eventType)) {
    return null;
  }

  const rawRow = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!rawRow || typeof rawRow !== 'object') {
    return null;
  }

  const row = rawRow as PublicRegistrationRow;

  return {
    eventType: payload.eventType,
    id: typeof row.id === 'string' ? row.id : null,
    event_id: typeof row.event_id === 'string' ? row.event_id : null,
    email: typeof row.email === 'string' ? row.email : null,
    status: typeof row.status === 'string' ? row.status : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

/**
 * Subscribes to public registration changes (INSERT, UPDATE, DELETE) for a single event.
 * Consumers can refresh or invalidate caches immediately for cross-device freshness.
 */
export function usePublicRegistrationsRealtime(
  eventId: string | undefined,
  options: UsePublicRegistrationsRealtimeOptions,
) {
  const { onRegistrationChange, enabled = true } = options;

  useEffect(() => {
    if (!eventId || !enabled) {
      return;
    }

    const channel = supabase
      .channel(`event-public-registrations:${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'public_registrations',
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          const parsed = toPublicRegistrationEvent(
            payload as RealtimePostgresChangesPayload<PublicRegistrationRow>,
          );

          if (!parsed) return;

          onRegistrationChange(parsed);
        },
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[event-public-registrations] realtime subscription issue', {
            eventId,
            status,
            error,
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, eventId, onRegistrationChange]);
}
