import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  errorResponse as sharedErrorResponse,
  successResponse as sharedSuccessResponse,
} from '@/shared/http.ts';
import { isSignedInMembersOnlyEvent, resolveVerifiedMember } from '@/shared/memberAuth.ts';
import { z } from '@/shared/validation.ts';

const schema = z.object({});

function sanitizePublicEventListingRow(row: Record<string, unknown>): Record<string, unknown> {
  const { metadata, ...rest } = row;
  const publicAccess =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>).public_registration_access
      : undefined;

  if (
    publicAccess === 'members' ||
    publicAccess === 'signed_in_members' ||
    publicAccess === 'members_and_public' ||
    publicAccess === 'public'
  ) {
    return { ...rest, public_registration_access: publicAccess };
  }

  return rest;
}

export async function handleGetPublicEventListing(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'get-public-event-listing',
    method: 'POST',
    schema,
    publicRateLimit: { scope: 'ip', ...RATE_LIMIT_PRESETS.getPublicEventListing },
  });

  const corsHeaders = guard.corsHeaders;
  if (!guard.valid) return guard.response;

  const client = guard.client;

  const { data: events, error } = await client
    .from('events')
    .select(
      'id, slug, title, description, location, starts_at, ends_at, registration_opens_at, registration_closes_at, allow_public_registrations, registration_mode, cover_image_key, metadata',
    )
    .eq('status', 'published')
    .order('starts_at', { ascending: true });

  if (error) {
    console.error('Failed to fetch event listing:', error.message);
    return sharedErrorResponse(corsHeaders, 500, 'Failed to fetch event listing');
  }

  const allEvents = events ?? [];
  const hasSignedInOnlyEvents = allEvents.some((event) => isSignedInMembersOnlyEvent(event));

  let visibleEvents = allEvents;
  if (hasSignedInOnlyEvents) {
    const memberAuth = await resolveVerifiedMember(req, client);
    if (!memberAuth.isVerifiedMember) {
      visibleEvents = allEvents.filter((event) => !isSignedInMembersOnlyEvent(event));
    }
  }

  return sharedSuccessResponse(corsHeaders, {
    events: visibleEvents.map((event) =>
      sanitizePublicEventListingRow(event as unknown as Record<string, unknown>),
    ),
  });
}
