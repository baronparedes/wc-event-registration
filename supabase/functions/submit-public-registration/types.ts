import type { createClient } from '@supabase/supabase-js';

import { POSTGRES_ERROR_CODES } from '@/shared/constants.ts';
import type { Database } from '@/shared/database.types.ts';
import { type FieldValidationError, z } from '@/shared/validation.ts';

export type EdgeSupabaseClient = ReturnType<typeof createClient<Database>>;
export type CorsHeaders = Record<string, string>;

export const submitPublicRegistrationRequestSchema = z.object({
  event_slug: z.string().trim().min(1, 'event_slug is required'),
  attendee: z.object({
    first_name: z.string().trim().min(1, 'attendee.first_name is required'),
    last_name: z.string().trim().min(1, 'attendee.last_name is required'),
    nickname: z.string().optional().nullable(),
    email: z.string().trim().email('attendee.email must be a valid email address'),
    phone: z.string().optional().nullable(),
  }),
  responses: z.record(z.string(), z.unknown()),
  idempotency_key: z.string().trim().min(1, 'idempotency_key is required'),
});

export type SubmitPublicRegistrationRequest = z.infer<typeof submitPublicRegistrationRequestSchema>;

export interface SubmitPublicRegistrationSuccess {
  success: true;
  registration_id: string;
  status: 'submitted' | 'updated';
  is_new: boolean;
  message: string;
}

export interface SubmitPublicRegistrationError {
  success: false;
  error: string;
  detail?: unknown;
  error_code?: string;
  errors?: FieldValidationError[];
}

export interface EventFieldRow {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  applicability: string;
  is_required: boolean;
  options: unknown;
  validation_rules: unknown;
}

export interface EventLookupRow {
  id: string;
  duplicate_policy: string;
  allow_public_registrations: boolean;
  registration_mode: 'open' | 'closed';
  registration_opens_at: string | null;
  registration_closes_at: string | null;
}

export interface PostgrestErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

export interface PublicRegistrationAnswerRow {
  answer_text: string | null;
  answer_json: unknown;
  public_registration_id: string;
  public_registrations: {
    status: string;
  } | null;
}

export type PublicRegistrationResolutionResult =
  | {
      ok: true;
      registrationId: string;
      status: 'submitted' | 'updated';
      isNew: boolean;
      shouldWriteAnswers: boolean;
    }
  | {
      ok: false;
      response: Response;
    };

export const REGISTRATION_EVENT_EMAIL_UNIQUE_CONSTRAINT =
  'public_registrations_event_email_unique_idx';
export const REGISTRATION_EVENT_IDEMPOTENCY_UNIQUE_CONSTRAINT =
  'public_registrations_event_idempotency_unique_idx';

export function resolveRegistrationScopeKey(
  duplicatePolicy: string,
  idempotencyKey: string,
): string {
  return duplicatePolicy === 'allow_multiple' || duplicatePolicy === 'allow_multiple_update'
    ? idempotencyKey
    : 'primary';
}

export function isUniqueConstraintError(
  error: PostgrestErrorLike | null,
  constraint: string,
): boolean {
  if (!error || error.code !== POSTGRES_ERROR_CODES.uniqueViolation) {
    return false;
  }

  const combinedMessage = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`;
  return combinedMessage.includes(constraint);
}

export function isPublicRegistrationUniqueConflict(error: PostgrestErrorLike | null): boolean {
  return (
    isUniqueConstraintError(error, REGISTRATION_EVENT_EMAIL_UNIQUE_CONSTRAINT) ||
    isUniqueConstraintError(error, REGISTRATION_EVENT_IDEMPOTENCY_UNIQUE_CONSTRAINT)
  );
}

export function jsonResponse(
  body: SubmitPublicRegistrationSuccess | SubmitPublicRegistrationError,
  status: number,
  corsHeaders: CorsHeaders,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
