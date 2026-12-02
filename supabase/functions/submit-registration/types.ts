import type { createClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/database.types.ts';
import type { FieldValidationError } from '@/shared/validation.ts';

export type EdgeSupabaseClient = ReturnType<typeof createClient<Database>>;
export type CorsHeaders = Record<string, string>;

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
  detail?: unknown;
  error_code?: string;
  errors?: FieldValidationError[];
}

export interface RegistrationAnswerRow {
  answer_text: string | null;
  registration_id: string;
  registrations: {
    status: string;
    user_id: string;
  } | null;
}

export interface UserRoleRow {
  id: string;
  role: string;
}

export interface UserLookupRow {
  id: string;
  role: string;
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

export type RegistrationResolutionResult =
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

export function jsonResponse(
  body: SubmitRegistrationSuccess | SubmitRegistrationError,
  status: number,
  corsHeaders: CorsHeaders,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
