import type { SupabaseClient } from '@/shared/handler.ts';

import type {
  AnswerRow,
  BaseAnswerColumns,
  EventLookupRow,
  ExistingRegistrationLookupResult,
  ExistingRegistrationRow,
  ExistingSubmissionLookupResult,
  FieldMetaRelation,
  FormAnswerRow,
  FormLookupRow,
} from './types.ts';

const RAW_TEXT_FIELD_TYPES = new Set([
  'text',
  'textarea',
  'email',
  'phone',
  'select',
  'radio',
  'date',
  'datetime',
]);

function extractFieldMeta(relation: FieldMetaRelation) {
  if (!relation) return null;
  return Array.isArray(relation) ? (relation[0] ?? null) : relation;
}

function extractAnswerValue(row: BaseAnswerColumns, fieldType: string | null): unknown {
  if (row.answer_json !== null) return row.answer_json;
  if (row.answer_boolean !== null) return row.answer_boolean;
  if (row.answer_number !== null) return row.answer_number;
  if (row.answer_date !== null) return row.answer_date;

  if (row.answer_text !== null) {
    // Keep text-like answers as raw strings; parsing "12" would coerce it to number 12.
    if (fieldType && RAW_TEXT_FIELD_TYPES.has(fieldType)) {
      return row.answer_text;
    }

    try {
      return JSON.parse(row.answer_text);
    } catch {
      return row.answer_text;
    }
  }

  return null;
}

function mapAnswerRowsToResponses(rows: AnswerRow[] | null | undefined): Record<string, unknown> {
  const responses: Record<string, unknown> = {};
  for (const row of rows ?? []) {
    const fieldMeta = extractFieldMeta(row.event_fields);
    const fieldKey = fieldMeta?.field_key ?? null;
    if (!fieldKey) continue;

    const value = extractAnswerValue(row, fieldMeta?.field_type ?? null);
    if (value !== null) {
      responses[fieldKey] = value;
    }
  }
  return responses;
}

function mapFormAnswerRowsToResponses(
  rows: FormAnswerRow[] | null | undefined,
): Record<string, unknown> {
  const responses: Record<string, unknown> = {};
  for (const row of rows ?? []) {
    const fieldMeta = extractFieldMeta(row.form_fields);
    const fieldKey = fieldMeta?.field_key ?? null;
    if (!fieldKey) continue;

    const value = extractAnswerValue(row, fieldMeta?.field_type ?? null);
    if (value !== null) {
      responses[fieldKey] = value;
    }
  }
  return responses;
}

export function isEventPublicOnly(eventData: EventLookupRow): boolean {
  const eventMetadata = (eventData.metadata ?? {}) as Record<string, unknown>;
  const publicAccess = eventMetadata.public_registration_access;
  return (
    publicAccess === 'public' ||
    (!publicAccess &&
      Boolean(eventData.allow_public_registrations) &&
      eventData.require_id_lookup === false)
  );
}

export function isEventNameLookupAllowed(eventData: EventLookupRow): boolean {
  const eventMetadata = (eventData.metadata ?? {}) as Record<string, unknown>;
  return eventMetadata.allow_name_lookup === true;
}

export function resolveFormMemberLookupMode(formData: FormLookupRow): 'both' | 'rfid' | 'name' {
  const formMetadata = (formData.metadata ?? {}) as Record<string, unknown>;
  const mode = formMetadata.member_lookup_mode;
  if (mode === 'rfid' || mode === 'name' || mode === 'both') {
    return mode;
  }
  return 'both';
}

export function isFormNameLookupAllowed(formData: FormLookupRow): boolean {
  return resolveFormMemberLookupMode(formData) !== 'rfid';
}

export function isFormIdLookupAllowed(formData: FormLookupRow): boolean {
  return resolveFormMemberLookupMode(formData) !== 'name';
}

export async function getEventBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<{ data: EventLookupRow | null; error: string | null }> {
  const { data, error } = await supabase
    .from('events')
    .select('id, duplicate_policy, allow_public_registrations, require_id_lookup, metadata')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: data as EventLookupRow | null, error: null };
}

export async function getFormBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<{ data: FormLookupRow | null; error: string | null }> {
  const { data, error } = await supabase
    .from('forms')
    .select('id, duplicate_policy, audience, metadata')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: data as FormLookupRow | null, error: null };
}

export async function getExistingRegistrationState(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
  duplicatePolicy: string,
): Promise<ExistingRegistrationLookupResult> {
  if (duplicatePolicy === 'allow_multiple' || duplicatePolicy === 'allow_multiple_update') {
    return { data: null, error: null };
  }

  let registrationQuery = supabase
    .from('registrations')
    .select('id, status')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .order('submitted_at', { ascending: false })
    .limit(1);

  if (duplicatePolicy !== 'block') {
    registrationQuery = registrationQuery.eq('registration_scope_key', 'primary');
  }

  const { data: existingRegistration, error: registrationError } =
    await registrationQuery.maybeSingle<ExistingRegistrationRow>();

  if (registrationError) {
    return { data: null, error: `registration_lookup:${registrationError.message}` };
  }

  if (!existingRegistration) {
    return { data: null, error: null };
  }

  const { data: answerRows, error: answersError } = await supabase
    .from('registration_answers')
    .select(
      'answer_text, answer_number, answer_boolean, answer_date, answer_json, event_fields!inner(field_key, field_type)',
    )
    .eq('registration_id', existingRegistration.id);

  if (answersError) {
    return { data: null, error: `answers_lookup:${answersError.message}` };
  }

  const responses = mapAnswerRowsToResponses((answerRows as AnswerRow[] | null) ?? null);

  return {
    data: {
      exists: true,
      edit_allowed: duplicatePolicy === 'allow_update',
      status: existingRegistration.status,
      responses,
    },
    error: null,
  };
}

export async function getExistingSubmissionState(
  supabase: SupabaseClient,
  formId: string,
  userId: string,
  duplicatePolicy: string,
): Promise<ExistingSubmissionLookupResult> {
  if (duplicatePolicy === 'allow_multiple') {
    return { data: null, error: null };
  }

  const { data: existingSubmission, error: submissionError } = await supabase
    .from('form_submissions')
    .select(
      'id, status, form_submission_answers(answer_text, answer_number, answer_boolean, answer_date, answer_json, form_fields!inner(field_key, field_type))',
    )
    .eq('form_id', formId)
    .eq('user_id', userId)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (submissionError) {
    return { data: null, error: `submission_lookup:${submissionError.message}` };
  }

  if (!existingSubmission) {
    return { data: null, error: null };
  }

  return {
    data: {
      exists: true,
      edit_allowed:
        duplicatePolicy === 'allow_update' || duplicatePolicy === 'allow_multiple_update',
      status: existingSubmission.status as 'submitted' | 'updated' | 'cancelled',
      responses: mapFormAnswerRowsToResponses(
        existingSubmission.form_submission_answers as FormAnswerRow[],
      ),
    },
    error: null,
  };
}
