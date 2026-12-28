import type { DynamicFieldType } from '@/lib/domain/dynamic-fields';

export type FormStatus = 'draft' | 'published' | 'archived';
export type FormAudience = 'members' | 'signed_in_members' | 'public' | 'members_and_public';
export type MemberAuthFailureReason = 'unauthenticated' | 'kiosk' | 'not_a_member';
export type FormDuplicatePolicy =
  | 'block'
  | 'allow_update'
  | 'allow_multiple'
  | 'allow_multiple_update';

export type AdminForm = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: FormStatus;
  duplicate_policy: FormDuplicatePolicy;
  audience: FormAudience;
  submission_opens_at?: string | null;
  submission_closes_at?: string | null;
  metadata: Record<string, unknown>;
  created_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
};

export type FormFieldApplicability = 'all' | 'member_only' | 'public_only';

export type FormField = {
  id: string;
  form_id: string;
  field_key: string;
  label: string;
  field_type: DynamicFieldType;
  is_required: boolean;
  is_active: boolean;
  placeholder: string | null;
  help_text: string | null;
  options: Array<{ label: string; value: string }>;
  validation_rules: Record<string, unknown>;
  field_applicability: FormFieldApplicability;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type FormSubmissionStatus =
  | 'submitted'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type FormSubmissionAnswer = {
  id: string;
  submission_id: string;
  form_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown | null;
  created_at: string;
  updated_at: string;
  form_fields?: {
    field_key: string;
    label: string;
    field_type: DynamicFieldType;
    validation_rules?: Record<string, unknown> | null;
  };
};

export type FormSubmission = {
  id: string;
  form_id: string;
  user_id: string | null;
  public_registrant_info: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
  } | null;
  status: FormSubmissionStatus;
  idempotency_key: string | null;
  source: string;
  submitted_at: string;
  created_at: string;
  updated_at: string;
  users?: {
    member_id: string;
    full_name: string;
    email: string | null;
  } | null;
  form_submission_answers?: FormSubmissionAnswer[];
};

export type MemberFormSubmissionApprovalItem = {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  title?: string | null;
  summary?: string | null;
  assigned_to_email: string | null;
  assigned_to_role?: string | null;
  approver_role_label?: string | null;
  decided_by_email: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  field_label: string | null;
  field_key: string | null;
};

export type MemberFormSubmissionAnswerItem = {
  id: string;
  form_field_id: string;
  field_key: string;
  label: string;
  field_type: string;
  answer_text: string | null;
  answer_number: number | null;
};

export type MemberFormSubmissionItem = {
  submission_id: string;
  form_id: string;
  form_title: string;
  form_slug: string;
  form_description: string | null;
  status: FormSubmissionStatus;
  submitted_at: string;
  updated_at: string;
  answers: MemberFormSubmissionAnswerItem[];
  approval_requests: MemberFormSubmissionApprovalItem[];
};

export type FormSubmissionRealtimeEventType = 'INSERT' | 'UPDATE' | 'DELETE';

export type FormSubmissionRealtimeEvent = {
  eventType: FormSubmissionRealtimeEventType;
  id: string | null;
  form_id: string | null;
  user_id: string | null;
  status: string | null;
  updated_at: string | null;
};

// ============================================================================
// Repository & Edge Function Boundary Types
// ============================================================================

export type DuplicateFormInput = {
  source_form_id: string;
  new_title: string;
  new_slug: string;
};

export type SubmitFormSubmissionPayload = {
  form_slug: string;
  member_id?: string;
  public_registrant_info?: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
  };
  responses: Record<string, unknown>;
  idempotency_key: string;
};

export type SubmitFormSubmissionResponse = {
  success: boolean;
  submission_id: string;
  status: 'submitted' | 'updated' | 'pending_approval';
  message: string;
  error?: string;
  error_code?: string;
  errors?: { fieldKey: string; message: string }[];
};

export interface GetPublicFormRequest {
  slug: string;
}

export interface GetPublicFormResponse {
  success: true;
  form: AdminForm | null;
  auth_required?: boolean;
  auth_reason?: MemberAuthFailureReason;
}

export interface PublicFormLookupResult {
  form: AdminForm | null;
  authRequired: boolean;
  authReason?: MemberAuthFailureReason;
}

export interface GetPublicFormFieldsRequest {
  form_id: string;
  audience?: 'members' | 'public';
}

export interface GetPublicFormFieldsResponse {
  success: true;
  fields: FormField[];
}

export interface GetPublicFormsResponse {
  success: true;
  forms: AdminForm[];
}
