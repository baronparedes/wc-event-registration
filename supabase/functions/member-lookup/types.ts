import { z } from '@/shared/validation.ts';

export const memberLookupRequestSchema = z
  .object({
    memberId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).optional(),
    eventSlug: z.string().trim().min(1).optional(),
    formSlug: z.string().trim().min(1).optional(),
  })
  .refine((value) => !(value.eventSlug && value.formSlug), {
    message: 'Only one of eventSlug or formSlug may be provided',
    path: ['formSlug'],
  })
  .refine((value) => Boolean(value.memberId || value.name), {
    message: 'Either memberId or name must be provided',
    path: ['memberId'],
  });

export type MemberLookupRequest = z.infer<typeof memberLookupRequestSchema>;

export interface MemberLookupProfile {
  member_token: string;
  role: string;
  first_name: string | null;
  last_initial: string | null;
  avatar_object_key: string | null;
}

export interface ExistingRegistrationState {
  exists: boolean;
  edit_allowed: boolean;
  status: 'submitted' | 'updated' | 'cancelled';
  responses: Record<string, unknown>;
}

export type FieldMetaRelation =
  | { field_key: string; field_type?: string | null }
  | { field_key: string; field_type?: string | null }[]
  | null;

export type BaseAnswerColumns = {
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown | null;
};

export type AnswerRow = BaseAnswerColumns & {
  event_fields: FieldMetaRelation;
};

export type FormAnswerRow = BaseAnswerColumns & {
  form_fields: FieldMetaRelation;
};

export type UserLookupRow = {
  id: string;
  member_id: string;
  email?: string | null;
  avatar_object_key: string | null;
  role: string;
  category: string;
  full_name: string;
  nickname: string | null;
  first_name: string | null;
  last_name: string | null;
};

export type EventLookupRow = {
  id: string;
  duplicate_policy: string;
  allow_public_registrations?: boolean;
  require_id_lookup?: boolean;
  metadata: unknown;
};

export type FormLookupRow = {
  id: string;
  duplicate_policy: string;
  audience?: string;
  metadata?: unknown;
};

export type ExistingRegistrationLookupResult = {
  data: ExistingRegistrationState | null;
  error: string | null;
};

export type ExistingSubmissionLookupResult = ExistingRegistrationLookupResult;

export type ExistingRegistrationRow = {
  id: string;
  status: ExistingRegistrationState['status'];
};
