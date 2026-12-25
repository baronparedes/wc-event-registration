import {
  createEdgeFunctionCaller,
  createEdgeFunctionTextCaller,
  supabase,
} from '@/lib/infrastructure';

import { exportRegistrationNamesResponseSchema } from './schemas';
import type {
  BulkUpsertRegistrationsRequest,
  BulkUpsertRegistrationsResponse,
  CancelRegistrationErrorResponse,
  CancelRegistrationRequest,
  CancelRegistrationResponse,
  ExportRegistrationNamesResponse,
  ReactivateRegistrationErrorResponse,
  ReactivateRegistrationRequest,
  ReactivateRegistrationResponse,
  RegistrationAnswerCount,
  RegistrationDetailJoinedAnswer,
  RegistrationDetailJoinedUser,
  RegistrationDetailRow,
  RegistrationListRow,
  RegistrationMemberRow,
  RegistrationNamesRequest,
  RegistrationNamesResponse,
  SubmitRegistrationError,
  SubmitRegistrationRequest,
  SubmitRegistrationResult,
  SubmitRegistrationSuccess,
} from './types';

export type {
  BulkUpsertRegistrationsRequest,
  BulkUpsertRegistrationsResponse,
  CancelRegistrationRequest,
  CancelRegistrationResponse,
  ExportRegistrationNamesResponse,
  ReactivateRegistrationRequest,
  ReactivateRegistrationResponse,
  RegistrationAnswerCount,
  RegistrationDetailJoinedAnswer,
  RegistrationDetailJoinedUser,
  RegistrationDetailRow,
  RegistrationListRow,
  RegistrationMemberRow,
  SubmitRegistrationError,
  SubmitRegistrationRequest,
  SubmitRegistrationResult,
  SubmitRegistrationSuccess,
};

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

export async function bulkUpsertRegistrations(
  input: BulkUpsertRegistrationsRequest,
): Promise<BulkUpsertRegistrationsResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertRegistrationsRequest,
    BulkUpsertRegistrationsResponse
  >('bulk-upsert-registrations');
  return caller(input);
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

export async function submitRegistration(
  data: SubmitRegistrationRequest,
): Promise<SubmitRegistrationResult> {
  const caller = createEdgeFunctionCaller<SubmitRegistrationRequest, SubmitRegistrationResult>(
    'submit-registration-v2',
  );
  return caller(data);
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

export async function downloadRegistrationsTemplateCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<{ event_id: string }>(
    'download-registrations-template',
  );
  return caller({ event_id: eventId });
}

export async function exportRegistrationsCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<{ event_id: string }>('export-registrations-csv');
  return caller({ event_id: eventId });
}
