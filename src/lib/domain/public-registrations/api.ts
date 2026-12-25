import {
  createEdgeFunctionCaller,
  createEdgeFunctionTextCaller,
  supabase,
} from '@/lib/infrastructure';

import type {
  BulkUpsertPublicRegistrationsRequest,
  BulkUpsertPublicRegistrationsResponse,
  CancelPublicRegistrationErrorResponse,
  CancelPublicRegistrationRequest,
  CancelPublicRegistrationResponse,
  PublicAttendeeCheckRequest,
  PublicRegistrationCheckResult,
  PublicRegistrationDetailJoinedAnswer,
  PublicRegistrationDetailRow,
  PublicRegistrationSummary,
  ReactivatePublicRegistrationErrorResponse,
  ReactivatePublicRegistrationRequest,
  ReactivatePublicRegistrationResponse,
  SubmitPublicRegistrationRequest,
  SubmitPublicRegistrationResult,
} from './types';

export type {
  BulkUpsertPublicRegistrationsRequest,
  BulkUpsertPublicRegistrationsResponse,
  CancelPublicRegistrationResponse,
  PublicRegistrationDetailJoinedAnswer,
  PublicRegistrationDetailRow,
  ReactivatePublicRegistrationRequest,
  ReactivatePublicRegistrationResponse,
};

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

export async function fetchEventPublicRegistrationsPage(params: {
  eventId: string;
  offset: number;
  pageSize: number;
  searchTerm?: string;
}): Promise<{ rows: PublicRegistrationSummary[]; count: number | null }> {
  const { eventId, offset, pageSize, searchTerm } = params;
  let query = supabase
    .from('public_registrations')
    .select('id, first_name, last_name, nickname, email, phone, status, submitted_at', {
      count: 'exact',
    })
    .eq('event_id', eventId)
    .order('submitted_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (searchTerm && searchTerm.length > 0) {
    const escapedSearchTerm = escapeOrFilterValue(searchTerm);
    query = query.or(
      `first_name.ilike.%${escapedSearchTerm}%,last_name.ilike.%${escapedSearchTerm}%,nickname.ilike.%${escapedSearchTerm}%,email.ilike.%${escapedSearchTerm}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw error;

  return { rows: (data ?? []) as PublicRegistrationSummary[], count };
}

export async function fetchPublicRegistrationDetailRow(
  registrationId: string,
): Promise<PublicRegistrationDetailRow> {
  const { data: registration, error: registrationError } = await supabase
    .from('public_registrations')
    .select(
      'id, event_id, first_name, last_name, nickname, email, phone, status, submitted_at, updated_at, public_registration_answers(id, event_field_id, answer_text, answer_number, answer_boolean, answer_date, answer_json, event_fields(id, field_key, label, field_type, display_order))',
    )
    .eq('id', registrationId)
    .single();

  if (registrationError || !registration) {
    throw new Error('Public registration not found');
  }

  return registration as unknown as PublicRegistrationDetailRow;
}

export async function bulkUpsertPublicRegistrations(
  input: BulkUpsertPublicRegistrationsRequest,
): Promise<BulkUpsertPublicRegistrationsResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertPublicRegistrationsRequest,
    BulkUpsertPublicRegistrationsResponse
  >('bulk-upsert-public-registrations');
  return caller(input);
}

export async function cancelPublicRegistration(
  data: CancelPublicRegistrationRequest,
): Promise<CancelPublicRegistrationResponse> {
  const caller = createEdgeFunctionCaller<
    CancelPublicRegistrationRequest,
    CancelPublicRegistrationResponse | CancelPublicRegistrationErrorResponse
  >('cancel-public-registration');
  const response = await caller(data);
  if (!('success' in response) || !response.success) {
    const error = response as CancelPublicRegistrationErrorResponse;
    throw new Error(error.error ?? 'Failed to cancel public registration');
  }
  return response;
}

export async function reactivatePublicRegistration(
  data: ReactivatePublicRegistrationRequest,
): Promise<ReactivatePublicRegistrationResponse> {
  const caller = createEdgeFunctionCaller<
    ReactivatePublicRegistrationRequest,
    ReactivatePublicRegistrationResponse | ReactivatePublicRegistrationErrorResponse
  >('reactivate-public-registration');
  const response = await caller(data);
  if (!('success' in response) || !response.success) {
    const error = response as ReactivatePublicRegistrationErrorResponse;
    throw new Error(error.error ?? 'Failed to reactivate public registration');
  }
  return response;
}

export async function fetchPublicAttendeeCheck(email: string, eventSlug: string) {
  const caller = createEdgeFunctionCaller<
    PublicAttendeeCheckRequest,
    PublicRegistrationCheckResult
  >('public-attendee-lookup');
  const response = await caller({ email, event_slug: eventSlug });

  if (!response.success) {
    if ('reason' in response && response.reason === 'not_found') {
      return null;
    }

    const reason = 'reason' in response ? String(response.reason) : 'Failed to check attendee';
    throw new Error(reason);
  }

  return response.existing_registration ?? null;
}

export async function submitPublicRegistration(
  data: SubmitPublicRegistrationRequest,
): Promise<Extract<SubmitPublicRegistrationResult, { success: true }>> {
  const caller = createEdgeFunctionCaller<
    SubmitPublicRegistrationRequest,
    SubmitPublicRegistrationResult
  >('submit-public-registration');
  const response = await caller(data);

  if (!response.success) {
    const error = response as Extract<SubmitPublicRegistrationResult, { success: false }>;
    throw new Error(error.message ?? 'Failed to submit registration');
  }

  return response;
}

export async function downloadPublicRegistrationsTemplateCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<{ event_id: string }>(
    'download-public-registrations-template',
  );
  return caller({ event_id: eventId });
}
