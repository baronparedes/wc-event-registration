export type ParsedMemberCsv = {
  headers: string[];
  rows: Record<string, string>[];
};

export type ParseMemberCsvResult =
  | { success: true; data: ParsedMemberCsv }
  | { success: false; error: string };

export interface MemberCsvPreparedRowInput {
  row_number: number;
  member_id: string;
  first_name: string;
  last_name: string;
  nickname: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: string;
  category: string;
  metadata: Record<string, unknown>;
}

export interface ExistingMemberImportSnapshot {
  id: string;
  member_id: string;
  first_name: string;
  last_name: string;
  nickname: string;
  is_active: boolean;
  email?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  role?: string | null;
  category?: string | null;
  metadata?: Record<string, unknown> | null;
}

export type MemberCsvPreviewOperation = 'insert' | 'update' | 'update_member_id' | 'error';

export interface MemberCsvFieldChange {
  field: string;
  label: string;
  old_value: string | null;
  new_value: string | null;
}

export interface MemberCsvNewDetail {
  field: string;
  label: string;
  value: string;
}

export interface MemberCsvPreviewRow {
  row_number: number;
  member_id: string;
  first_name: string;
  last_name: string;
  nickname: string;
  role: string;
  category: string;
  operation: MemberCsvPreviewOperation;
  target_user_id?: string;
  target_member_id?: string;
  errors: string[];
  field_changes: MemberCsvFieldChange[];
  new_member_details: MemberCsvNewDetail[];
}

export interface MemberCsvPreviewSummary {
  total_rows: number;
  insert_count: number;
  update_count: number;
  update_member_id_count: number;
  error_count: number;
}

export interface BuildMemberCsvPreparedRowsResult {
  rows: MemberCsvPreparedRowInput[];
  errors: string[];
}

export interface BuildMemberCsvImportPreviewResult {
  rows: MemberCsvPreviewRow[];
  summary: MemberCsvPreviewSummary;
}
