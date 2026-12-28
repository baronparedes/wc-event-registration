import type {
  RecruitmentApplicationStatus,
  RecruitmentRole,
  RecruitmentStepKey,
  RecruitmentSurveyAnswer,
} from '../types';
import type { GlcStatus } from './normalizers';

export interface RecruitmentImportSpiritualBackground extends Record<string, unknown> {
  ccf_member_since?: string;
  other_ministries?: string | null;
  glc1_status?: GlcStatus;
  glc2_status?: GlcStatus;
}

export interface RecruitmentImportPipelineTx {
  step_number: number;
  step_key: RecruitmentStepKey;
  attempt_number: number;
  transaction_type: 'scheduled' | 'completed' | 'skipped';
  status: 'scheduled' | 'completed' | 'skipped';
  scheduled_at?: string | null;
  completed_at?: string | null;
  notes?: string;
}

export interface RecruitmentImportApplicationPayload {
  email: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  full_name?: string;
  nickname: string;
  phone: string;
  date_of_birth: string;
  gender: 'Male' | 'Female';
  life_stage: string;
  desired_role: RecruitmentRole;
  confirmed_role?: RecruitmentRole | null;
  status: RecruitmentApplicationStatus;
  current_step: number;
  created_at?: string;
  applicant_attested_at?: string;
  personal_details: Record<string, unknown>;
  emergency_contact: Record<string, unknown>;
  application_history: Record<string, unknown>;
  spiritual_background: RecruitmentImportSpiritualBackground;
  dgroup_info: Record<string, unknown>;
  is_endorsed: boolean;
  survey_answers: Record<string, RecruitmentSurveyAnswer>;
  survey_score: number;
  survey_total: number;
  transactions: RecruitmentImportPipelineTx[];
}

export interface RecruitmentImportPreviewRow {
  rowNumber: number;
  fullName: string;
  email: string;
  desiredRole: RecruitmentRole;
  status: RecruitmentApplicationStatus;
  inferredStep: number;
  legacyId: string | number | null;
  isValid: boolean;
  isDuplicate: boolean;
  errors: string[];
  warnings: string[];
  payload: RecruitmentImportApplicationPayload;
}

export interface RecruitmentImportPreviewSummary {
  totalRows: number;
  validRowsCount: number;
  duplicateRowsCount: number;
  errorRowsCount: number;
}

export interface ParseRecruitmentCsvResult {
  success: boolean;
  error?: string;
  rows: RecruitmentImportPreviewRow[];
  summary: RecruitmentImportPreviewSummary;
}
