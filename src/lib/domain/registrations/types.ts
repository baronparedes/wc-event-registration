import type { z } from 'zod';

import type { DynamicFieldResponseValues, EventFieldType } from '@/lib/domain/event-fields';

import type { BulkRegistrationCsvRowInput } from './csv-parser';
import type { exportRegistrationNamesResponseSchema } from './schemas';

export type RegistrationStatus = 'submitted' | 'updated' | 'cancelled';

export type AdminRegistration = {
  id: string;
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  submitted_at: string;
  updated_at: string | null;
};

export type AdminRegistrationWithMember = AdminRegistration & {
  member_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  category: string;
  answer_count: number;
};

export type RegistrationFieldResponse = {
  field_id: string;
  field_name: string;
  field_label: string;
  field_type: EventFieldType;
  answer: string | number | boolean | string[] | null;
};

export type AdminRegistrationDetail = {
  registration: AdminRegistration;
  member: {
    user_id: string;
    member_id: string;
    full_name: string;
    email: string;
    phone: string | null;
    nickname: string | null;
    role: string;
    category: string;
  };
  fieldResponses: RegistrationFieldResponse[];
};

export const REGISTRATION_SHARE_FIELDS = [
  'full_name',
  'member_id',
  'email',
  'phone',
  'metadata',
  'role',
  'category',
  'registration_status',
  'submitted_at',
  'updated_at',
] as const;

export type RegistrationShareField = (typeof REGISTRATION_SHARE_FIELDS)[number];

export type RegistrationShareRow = Record<RegistrationShareField, string>;

export const REGISTRATION_SHARE_FIELD_LABELS: Record<RegistrationShareField, string> = {
  full_name: 'Full Name',
  member_id: 'Member ID',
  email: 'Email',
  phone: 'Phone',
  metadata: 'Metadata',
  role: 'Role',
  category: 'Category',
  registration_status: 'Registration Status',
  submitted_at: 'Submitted At',
  updated_at: 'Updated At',
};

export type RegistrationShareAnswerField = {
  field_id: string;
  label: string;
};

export type RegistrationSharePayloadRow = RegistrationShareRow & {
  answer_values: Record<string, string>;
};

export type RegistrationRealtimeEventType = 'INSERT' | 'UPDATE' | 'DELETE';

export type RegistrationRealtimeEvent = {
  eventType: RegistrationRealtimeEventType;
  id: string | null;
  event_id: string | null;
  user_id: string | null;
  status: string | null;
  updated_at: string | null;
};

// ============================================================================
// Repository & Edge Function Boundary Types
// ============================================================================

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

export interface CancelRegistrationRequest {
  registration_id: string;
  reason?: string;
}

export interface CancelRegistrationResponse {
  success: true;
  registration_id: string;
}

export interface CancelRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
}

export interface ReactivateRegistrationRequest {
  registration_id: string;
}

export interface ReactivateRegistrationResponse {
  success: true;
  registration_id: string;
}

export interface ReactivateRegistrationErrorResponse {
  success: false;
  error: string;
  error_code?: string;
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

export interface RegistrationNamesRequest {
  event_id: string;
  response_mode: 'names_json';
}

export interface RegistrationNamesResponse {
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
