import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type { BulkPublicRegistrationCsvRowInput } from './csv-parser';
import type {
  CancelPublicRegistrationRequest,
  PublicRegistrationCheckResult,
  PublicRegistrationSummary,
  SubmitPublicRegistrationRequest,
  SubmitPublicRegistrationResult,
} from './types';

export interface PublicRegistrationDetailJoinedAnswer {
  id: string;
  event_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown;
  event_fields: {
    id: string;
    field_key: string;
    label: string;
    field_type: string;
    display_order: number;
  } | null;
}

export interface PublicRegistrationDetailRow {
  id: string;
  event_id: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  email: string;
  phone: string | null;
  status: string;
  submitted_at: string;
  updated_at: string;
  public_registration_answers: PublicRegistrationDetailJoinedAnswer[] | null;
}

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

  if (error) {
    throw error;
  }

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

export type BulkUpsertPublicRegistrationsRequest = {
  event_id: string;
  rows: BulkPublicRegistrationCsvRowInput[];
  uploaded_field_keys?: string[];
};

export type BulkUpsertPublicRegistrationsResponse = {
  success: boolean;
  imported_count: number;
  created_count: number;
  updated_count: number;
  error?: string;
};

export async function bulkUpsertPublicRegistrations(
  input: BulkUpsertPublicRegistrationsRequest,
): Promise<BulkUpsertPublicRegistrationsResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertPublicRegistrationsRequest,
    BulkUpsertPublicRegistrationsResponse
  >('bulk-upsert-public-registrations');
  return caller(input);
}

export interface CancelPublicRegistrationResponse {
  success: true;
  registration_id: string;
}

interface CancelPublicRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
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

export interface ReactivatePublicRegistrationRequest {
  registration_id: string;
}

export interface ReactivatePublicRegistrationResponse {
  success: true;
  registration_id: string;
}

interface ReactivatePublicRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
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

interface PublicAttendeeCheckRequest {
  email: string;
  event_slug: string;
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
