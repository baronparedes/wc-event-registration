import { z } from 'zod';

import type { DynamicFieldResponseValues } from '@/lib/domain/event-fields';
import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type { BulkRegistrationCsvRowInput } from './csv-parser';
import { exportRegistrationNamesResponseSchema } from './schemas';
import type { RegistrationStatus } from './types';

export type ExportRegistrationNamesResponse = z.infer<typeof exportRegistrationNamesResponseSchema>;

export type RegistrationAnswerCount = {
  count: number | null;
};

export type RegistrationListRow = {
  id: string;
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  submitted_at: string;
  updated_at: string | null;
  registration_answers?: RegistrationAnswerCount[] | null;
};

export type RegistrationMemberRow = {
  id: string;
  member_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role?: unknown;
  category?: unknown;
};

export interface RegistrationDetailJoinedUser {
  id: string;
  member_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  nickname: string | null;
  role?: unknown;
  category?: unknown;
}

export interface RegistrationDetailJoinedAnswer {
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

export interface RegistrationDetailRow {
  id: string;
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  submitted_at: string;
  updated_at: string | null;
  users: RegistrationDetailJoinedUser | RegistrationDetailJoinedUser[] | null;
  registration_answers: RegistrationDetailJoinedAnswer[] | null;
}

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

export async function searchRegistrationUserIds(searchTerm: string): Promise<string[]> {
  const escapedSearchTerm = escapeOrFilterValue(searchTerm);
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .or(
      `full_name.ilike.%${escapedSearchTerm}%,member_id.ilike.%${escapedSearchTerm}%,email.ilike.%${escapedSearchTerm}%,first_name.ilike.%${escapedSearchTerm}%,last_name.ilike.%${escapedSearchTerm}%,nickname.ilike.%${escapedSearchTerm}%,role.ilike.%${escapedSearchTerm}%`,
    );
  if (error) throw error;
  return (data as { id: string }[] | null)?.map((u) => u.id) ?? [];
}

export async function fetchEventRegistrationsPage(params: {
  eventId: string;
  offset: number;
  pageSize: number;
  userIds?: string[];
}): Promise<{ rows: RegistrationListRow[]; count: number | null }> {
  const { eventId, offset, pageSize, userIds } = params;
  let registrationsQuery = supabase
    .from('registrations')
    .select(
      'id, event_id, user_id, status, submitted_at, updated_at, registration_answers(count)',
      { count: 'exact' },
    )
    .eq('event_id', eventId)
    .order('submitted_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (userIds) {
    registrationsQuery = registrationsQuery.in('user_id', userIds);
  }

  const { data, error, count } = await registrationsQuery;
  if (error) throw error;
  return { rows: (data ?? []) as RegistrationListRow[], count };
}

export async function fetchRegistrationMembersByIds(
  userIds: string[],
): Promise<RegistrationMemberRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, member_id, full_name, email, phone, role, category')
    .in('id', userIds);
  if (error) throw error;
  return (data ?? []) as RegistrationMemberRow[];
}

export async function fetchRegistrationDetail(
  registrationId: string,
): Promise<RegistrationDetailRow> {
  const { data, error } = await supabase
    .from('registrations')
    .select(
      `
          id, event_id, user_id, status, submitted_at, updated_at,
          users!inner(id, member_id, full_name, email, phone, nickname, role, category),
          registration_answers(
            id, event_field_id, answer_text, answer_number, answer_boolean, answer_date, answer_json,
            event_fields(id, field_key, label, field_type, display_order)
          )
        `,
    )
    .eq('id', registrationId)
    .single();

  if (error || !data) {
    throw new Error('Registration not found');
  }

  return data as unknown as RegistrationDetailRow;
}

export type BulkUpsertRegistrationsRequest = {
  event_id: string;
  rows: BulkRegistrationCsvRowInput[];
  uploaded_field_keys?: string[];
};

export type BulkUpsertRegistrationsResponse = {
  success: boolean;
  imported_count: number;
  created_count: number;
  updated_count: number;
  error?: string;
};

export async function bulkUpsertRegistrations(
  input: BulkUpsertRegistrationsRequest,
): Promise<BulkUpsertRegistrationsResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertRegistrationsRequest,
    BulkUpsertRegistrationsResponse
  >('bulk-upsert-registrations');
  return caller(input);
}

export interface CancelRegistrationRequest {
  registration_id: string;
  reason?: string;
}

export interface CancelRegistrationResponse {
  success: true;
  registration_id: string;
}

interface CancelRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
}

export async function cancelRegistration(
  data: CancelRegistrationRequest,
): Promise<CancelRegistrationResponse> {
  const caller = createEdgeFunctionCaller<
    CancelRegistrationRequest,
    CancelRegistrationResponse | CancelRegistrationErrorResponse
  >('cancel-registration');
  const response = await caller(data);
  if (!('success' in response) || !response.success) {
    const error = response as CancelRegistrationErrorResponse;
    throw new Error(error.error ?? 'Failed to cancel registration');
  }
  return response;
}

export interface ReactivateRegistrationRequest {
  registration_id: string;
}

export interface ReactivateRegistrationResponse {
  success: true;
  registration_id: string;
}

interface ReactivateRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
}

export async function reactivateRegistration(
  data: ReactivateRegistrationRequest,
): Promise<ReactivateRegistrationResponse> {
  const caller = createEdgeFunctionCaller<
    ReactivateRegistrationRequest,
    ReactivateRegistrationResponse | ReactivateRegistrationErrorResponse
  >('reactivate-registration');
  const response = await caller(data);
  if (!('success' in response) || !response.success) {
    const error = response as ReactivateRegistrationErrorResponse;
    throw new Error(error.error ?? 'Failed to reactivate registration');
  }
  return response;
}

export interface SubmitRegistrationRequest {
  event_slug: string;
  member_token: string;
  responses: DynamicFieldResponseValues;
  idempotency_key: string;
}

export interface SubmitRegistrationSuccess {
  success: true;
  registration_id: string;
  status: 'submitted' | 'updated';
  is_new: boolean;
  message: string;
}

export interface SubmitRegistrationError {
  success: false;
  error: string;
  error_code?: string;
  error_detail?: string;
  errors?: Array<{
    fieldKey: string;
    message: string;
  }>;
}

export type SubmitRegistrationResult = SubmitRegistrationSuccess | SubmitRegistrationError;

export async function submitRegistration(
  data: SubmitRegistrationRequest,
): Promise<SubmitRegistrationResult> {
  const caller = createEdgeFunctionCaller<SubmitRegistrationRequest, SubmitRegistrationResult>(
    'submit-registration-v2',
  );
  return caller(data);
}

interface RegistrationNamesRequest {
  event_id: string;
  response_mode: 'names_json';
}

interface RegistrationNamesResponse {
  success: boolean;
  event_title: string;
  row_count: number;
  answer_fields: Array<{
    field_id: string;
    label: string;
  }>;
  rows: Array<{
    full_name: string;
    member_id: string;
    email: string;
    phone: string;
    metadata: string;
    role: string;
    category: string;
    registration_status: string;
    submitted_at: string;
    updated_at: string;
    answer_values: Record<string, string>;
  }>;
}

export async function fetchRegistrationNames(
  eventId: string,
): Promise<ExportRegistrationNamesResponse> {
  const caller = createEdgeFunctionCaller<RegistrationNamesRequest, RegistrationNamesResponse>(
    'export-registrations-csv',
  );
  const payload = await caller({ event_id: eventId, response_mode: 'names_json' });
  const parsed = exportRegistrationNamesResponseSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error('Failed to parse registration names response');
  }

  return parsed.data;
}
