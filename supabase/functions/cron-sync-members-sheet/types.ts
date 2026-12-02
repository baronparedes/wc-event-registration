export interface ExistingMember {
  id: string;
  member_id: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  email: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  role?: string | null;
  category?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ParsedSheetMemberRow {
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
  clear_metadata_keys: string[];
}

export interface ResolvedSheetUpsertRow {
  operation: 'insert' | 'update';
  target_id?: string;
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
  clear_metadata_keys: string[];
}

export interface SkippedSyncRow {
  row_number: number;
  member_id: string;
  reasons: string[];
}

export type SyncPreviewOperation = 'insert' | 'update' | 'update_member_id' | 'error';

export interface SyncPreviewFieldChange {
  field: string;
  label: string;
  old_value: string | null;
  new_value: string | null;
}

export interface SyncPreviewNewDetail {
  field: string;
  label: string;
  value: string;
}

export interface SyncPreviewRow {
  row_number: number;
  member_id: string;
  first_name: string;
  last_name: string;
  nickname: string;
  role: string;
  category: string;
  operation: SyncPreviewOperation;
  target_user_id?: string;
  target_member_id?: string;
  errors: string[];
  field_changes: SyncPreviewFieldChange[];
  new_member_details: SyncPreviewNewDetail[];
}

export interface SyncPreviewSummary {
  total_rows: number;
  insert_count: number;
  update_count: number;
  update_member_id_count: number;
  unchanged_count: number;
  error_count: number;
}

export interface SyncPreviewBuildResult {
  rows: SyncPreviewRow[];
  summary: SyncPreviewSummary;
}

export function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim();
}
