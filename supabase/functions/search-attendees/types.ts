import { z } from '@/shared/validation.ts';

export const searchAttendeesRequestSchema = z.object({
  event_id: z.string().uuid('Invalid event ID.'),
  search_token: z.string().trim().min(1, 'Search token is required.').max(120),
});

export type SearchAttendeesRequest = z.infer<typeof searchAttendeesRequestSchema>;

export type UserSearchRow = {
  id: string;
  avatar_object_key: string | null;
  member_id: string | null;
  last_name: string | null;
  full_name: string;
  email: string | null;
  role: string | null;
  category: string | null;
  nickname: string | null;
};

export type RegistrationSearchRow = {
  id: string;
  user_id: string;
  status: 'submitted' | 'updated' | 'cancelled';
  submitted_at: string;
  users: UserSearchRow;
};

export type PublicRegistrationSearchRow = {
  id: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  email: string | null;
  status: 'submitted' | 'updated' | 'cancelled';
  submitted_at: string;
};

export type CheckInRow = {
  registration_id: string | null;
  public_registration_id?: string | null;
  first_checked_in_at: string;
};

export type AttendanceFieldMeta = {
  id: string;
  field_type: string;
  field_key: string;
  label: string;
  display_order: number;
};

export type AttendanceAnswerRow = {
  registration_id: string;
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  attendance_fields: AttendanceFieldMeta;
};

export type PublicAttendanceAnswerRow = {
  public_registration_id: string;
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  attendance_fields: AttendanceFieldMeta;
};

export type AnswerSummarySource = {
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  attendance_fields: AttendanceFieldMeta;
};

export type RegistrationAnswerRow = {
  registration_id: string;
  event_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown;
  event_fields: AttendanceFieldMeta;
};

export type PublicRegistrationAnswerRow = {
  public_registration_id: string;
  event_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown;
  event_fields: AttendanceFieldMeta;
};
