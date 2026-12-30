import { createEdgeFunctionCaller, logger, supabase } from '@/lib/infrastructure';

import type { RecruitmentCsvRecord } from './csv';
import type { RecruitmentImportApplicationPayload } from './importCsv';
import {
  normalizeApplicantRecruitmentView,
  normalizeBatchCompletableApplicant,
  normalizeEligibleOrientationApplicant,
  normalizeEndorsementRecord,
  normalizeMyRecruitmentAssignment,
  normalizeRecruiterNote,
  normalizeRecruitmentApplication,
  normalizeRecruitmentEvaluationSheet,
  normalizeRecruitmentInterviewSheet,
  normalizeRecruitmentPipelineTransaction,
  normalizeReviewerUser,
} from './nameNormalization';
import {
  type AddRecruiterNotePayload,
  type AdminUpdateStageInput,
  type RecruitmentSettingsInput,
  type RecruitmentStep1Input,
  applicantRecruitmentViewSchema,
  evaluationTemplatesMapSchema,
  interviewTemplateSchema,
  publicRecruitmentConfigSchema,
  recruitmentApplicationRecordSchema,
  recruitmentEvaluationSheetSchema,
  recruitmentInterviewSheetSchema,
  recruitmentPipelineTransactionSchema,
  recruitmentSettingsRecordSchema,
} from './schemas';
import type {
  ActiveMemberReactivationSummary,
  ApplicantRecruitmentView,
  BatchCompletableApplicant,
  BatchCompletableStepNumber,
  BatchCompleteRecruitmentStepInput,
  BatchCompleteRecruitmentStepResponse,
  BatchScheduleOrientationInput,
  BatchScheduleOrientationResponse,
  BulkImportRecruitmentResponse,
  DeployRecruitmentApplicantResponse,
  EligibleOrientationApplicant,
  EndorsementRecord,
  MyRecruitmentAssignment,
  MyRecruitmentAssignmentDetail,
  OverrideRecruitmentDetailsInput,
  OverrideRecruitmentDetailsResponse,
  PublicRecruitmentConfig,
  RecruiterNote,
  RecruitmentApplication,
  RecruitmentApplicationByTokenResult,
  RecruitmentApplicationDetail,
  RecruitmentEdgeResponse,
  RecruitmentEvaluationSheet,
  RecruitmentInterviewSheet,
  RecruitmentOverrideRowItem,
  RecruitmentOverridesQuickFilter,
  RecruitmentPipelineTransaction,
  RecruitmentSettings,
  RecruitmentStepNumber,
  ReviewerUserItem,
  SaveRecruitmentEvaluationInput,
  SaveRecruitmentEvaluationResponse,
  SaveRecruitmentInterviewInput,
  SaveRecruitmentInterviewResponse,
  StartMemberReactivationPayload,
  StartMemberReactivationResponse,
  SurveyQuestionItem,
} from './types';

export type {
  ActiveMemberReactivationSummary,
  BatchCompletableApplicant,
  BatchCompletableStepNumber,
  BatchCompleteRecruitmentStepInput,
  BatchCompleteRecruitmentStepResponse,
  BatchScheduleOrientationInput,
  BatchScheduleOrientationResponse,
  BulkImportRecruitmentResponse,
  DeployRecruitmentApplicantResponse,
  EligibleOrientationApplicant,
  StartMemberReactivationPayload,
  StartMemberReactivationResponse,
};

const callBatchCompleteRecruitmentStep = createEdgeFunctionCaller<
  BatchCompleteRecruitmentStepInput,
  BatchCompleteRecruitmentStepResponse
>('batch-complete-recruitment-step');

const callSaveRecruitmentInterview = createEdgeFunctionCaller<
  SaveRecruitmentInterviewInput,
  SaveRecruitmentInterviewResponse
>('save-recruitment-interview');

const callSaveRecruitmentEvaluation = createEdgeFunctionCaller<
  SaveRecruitmentEvaluationInput,
  SaveRecruitmentEvaluationResponse
>('save-recruitment-evaluation');

const callBatchScheduleOrientation = createEdgeFunctionCaller<
  BatchScheduleOrientationInput,
  BatchScheduleOrientationResponse
>('batch-schedule-orientation');

const callStartMemberReactivation = createEdgeFunctionCaller<
  StartMemberReactivationPayload,
  StartMemberReactivationResponse
>('start-member-reactivation');

const callBulkImportRecruitmentApplications = createEdgeFunctionCaller<
  { rows: RecruitmentImportApplicationPayload[] },
  BulkImportRecruitmentResponse
>('bulk-import-recruitment-applications');

const callSubmitRecruitmentApplication = createEdgeFunctionCaller<
  RecruitmentStep1Input,
  RecruitmentEdgeResponse
>('submit-recruitment-application');

const callUpdateRecruitmentStage = createEdgeFunctionCaller<
  AdminUpdateStageInput,
  RecruitmentEdgeResponse
>('update-recruitment-stage');

const callDeployRecruitmentApplicant = createEdgeFunctionCaller<
  { application_id: string },
  DeployRecruitmentApplicantResponse
>('deploy-recruitment-applicant');

const callUpdateRecruitmentSettings = createEdgeFunctionCaller<
  RecruitmentSettingsInput,
  RecruitmentEdgeResponse
>('update-recruitment-settings');

const callOverrideRecruitmentDetails = createEdgeFunctionCaller<
  OverrideRecruitmentDetailsInput,
  OverrideRecruitmentDetailsResponse
>('override-recruitment-details');

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (character) => `\\${character}`);
}

export async function fetchRecruitmentSettings(): Promise<RecruitmentSettings> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value, updated_at')
    .eq('key', 'recruitment')
    .single();

  if (error) throw new Error(`Failed to fetch recruitment settings: ${error.message}`);

  const rawValue =
    data.value && typeof data.value === 'object' && !Array.isArray(data.value)
      ? (data.value as Record<string, unknown>)
      : {};

  const result = recruitmentSettingsRecordSchema.safeParse({
    id: 1,
    ...rawValue,
    updated_at: data.updated_at,
  });
  if (!result.success) throw new Error('Recruitment settings response is invalid');
  return result.data;
}

export async function fetchPublicRecruitmentConfig(): Promise<PublicRecruitmentConfig> {
  const { data, error } = await supabase.rpc('get_public_recruitment_config');
  if (error) throw new Error(`Failed to fetch public recruitment config: ${error.message}`);

  const result = publicRecruitmentConfigSchema.safeParse(data);
  if (!result.success) throw new Error('Public recruitment config response is invalid');
  return result.data;
}

export async function updateRecruitmentSettings(
  input: RecruitmentSettingsInput,
): Promise<RecruitmentSettings> {
  const response = await callUpdateRecruitmentSettings(input);
  if (!response.success || !response.settings) {
    throw new Error(response.error || 'Failed to update recruitment settings');
  }

  const result = recruitmentSettingsRecordSchema.safeParse(response.settings);
  if (!result.success) throw new Error('Updated recruitment settings response is invalid');
  return result.data;
}

export async function fetchMyRecruitmentApplication(): Promise<ApplicantRecruitmentView | null> {
  const { data, error } = await supabase.rpc('get_my_recruitment_application');
  if (error) throw new Error(`Failed to fetch recruitment application: ${error.message}`);
  if (data === null) return null;

  const result = applicantRecruitmentViewSchema.safeParse(data);
  if (!result.success) {
    logger.error('Failed to parse applicant recruitment view', {
      error: result.error.format(),
      data,
    });
    throw new Error('Applicant recruitment response is invalid');
  }
  return normalizeApplicantRecruitmentView(result.data);
}

export async function fetchRecruitmentApplicationByToken(
  token: string,
): Promise<RecruitmentApplicationByTokenResult | null> {
  const { data, error } = await supabase.rpc('get_recruitment_application_by_token', {
    p_token: token,
  });
  if (error) throw new Error(`Failed to fetch recruitment application: ${error.message}`);
  if (data === null) return null;

  if (
    typeof data === 'object' &&
    data !== null &&
    'expired' in data &&
    Boolean((data as { expired: unknown }).expired)
  ) {
    return {
      expired: true,
      status: (data as { status: RecruitmentApplication['status'] }).status,
    };
  }

  const result = applicantRecruitmentViewSchema.safeParse(data);
  if (!result.success) {
    logger.error('Failed to parse applicant recruitment view by token', {
      error: result.error.format(),
      data,
    });
    throw new Error('Applicant recruitment response is invalid');
  }
  return {
    expired: false,
    ...normalizeApplicantRecruitmentView(result.data),
  };
}

export async function submitRecruitmentApplication(
  input: RecruitmentStep1Input,
): Promise<RecruitmentEdgeResponse> {
  const response = await callSubmitRecruitmentApplication(input);
  if (!response.success)
    throw new Error(response.error || 'Failed to submit recruitment application');
  return response;
}

export async function updateRecruitmentStage(
  input: AdminUpdateStageInput,
): Promise<RecruitmentEdgeResponse> {
  const response = await callUpdateRecruitmentStage(input);
  if (!response.success) throw new Error(response.error || 'Failed to update recruitment stage');
  return response;
}

export async function deployRecruitmentApplicant(
  applicationId: string,
): Promise<DeployRecruitmentApplicantResponse> {
  const response = await callDeployRecruitmentApplicant({ application_id: applicationId });
  if (!response.success)
    throw new Error(response.error || 'Failed to deploy recruitment applicant');
  return response;
}

export async function archiveRecruitmentApplicant(params: {
  applicationId: string;
  notes?: string | null;
}): Promise<RecruitmentEdgeResponse> {
  const response = await callUpdateRecruitmentStage({
    action: 'archive_applicant',
    application_id: params.applicationId,
    notes: params.notes ?? null,
  });
  if (!response.success) {
    throw new Error(response.error || 'Failed to archive recruitment applicant');
  }
  return response;
}

export async function restoreRecruitmentApplicant(params: {
  applicationId: string;
  notes?: string | null;
}): Promise<RecruitmentEdgeResponse> {
  const response = await callUpdateRecruitmentStage({
    action: 'restore_applicant',
    application_id: params.applicationId,
    notes: params.notes ?? null,
  });
  if (!response.success) {
    throw new Error(response.error || 'Failed to restore recruitment applicant');
  }
  return response;
}

export async function addRecruiterNote(
  payload: AddRecruiterNotePayload,
): Promise<RecruitmentEdgeResponse> {
  const response = await callUpdateRecruitmentStage({
    action: 'add_note',
    application_id: payload.application_id,
    step_number: payload.step_number,
    notes: payload.content,
  });
  if (!response.success) {
    throw new Error(response.error || 'Failed to add recruiter note');
  }
  return response;
}

export async function uploadRecruitmentApplicantAvatar(params: {
  applicationId: string;
  imageBase64: string;
}): Promise<string> {
  const response = await callUpdateRecruitmentStage({
    action: 'upload_avatar',
    application_id: params.applicationId,
    image_base64: params.imageBase64,
  });
  if (!response.success) {
    throw new Error(response.error || 'Failed to upload applicant avatar');
  }
  return response.avatar_object_key || '';
}

export async function fetchAdminRecruitmentApplicationsPage(params: {
  offset: number;
  pageSize: number;
  searchTerm?: string;
  status?: RecruitmentApplication['status'];
  currentStep?: number;
  role?: string;
}): Promise<{ rows: RecruitmentApplication[]; count: number | null }> {
  const { offset, pageSize, searchTerm, status, currentStep, role } = params;
  let query = supabase
    .from('recruitment_applications')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (status) query = query.eq('status', status);
  if (currentStep) query = query.eq('current_step', currentStep);
  if (role) {
    query = query.or(`desired_role.eq.${role},confirmed_role.eq.${role}`);
  }
  if (searchTerm?.trim()) {
    const term = escapeOrFilterValue(searchTerm.trim());
    query = query.or(
      `full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%,desired_role.ilike.%${term}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(`Failed to fetch recruitment applications: ${error.message}`);

  const approvalIds = (data ?? [])
    .map((row) =>
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: unknown }).dgroup_approval_id
        : null,
    )
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  const statusMap = new Map<string, string>();
  if (approvalIds.length > 0) {
    const { data: approvals, error: approvalsError } = await supabase
      .from('approval_requests')
      .select('id, status')
      .in('id', approvalIds);
    if (!approvalsError && approvals) {
      for (const appr of approvals) {
        statusMap.set(appr.id, appr.status);
      }
    }
  }

  const rows = (data ?? []).map((row) => {
    const approvalId =
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: string | null }).dgroup_approval_id
        : null;
    const approvalStatus = approvalId ? (statusMap.get(approvalId) ?? null) : null;
    const result = recruitmentApplicationRecordSchema.safeParse({
      ...row,
      dgroup_approval_status: approvalStatus,
    });
    if (!result.success) throw new Error('Recruitment application response is invalid');
    return normalizeRecruitmentApplication(result.data);
  });

  return { rows, count };
}

export async function fetchAdminRecruitmentApplicationsForExport(params?: {
  searchTerm?: string;
  status?: RecruitmentApplication['status'];
  currentStep?: number;
  role?: string;
}): Promise<RecruitmentCsvRecord[]> {
  let query = supabase
    .from('recruitment_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (params?.status) query = query.eq('status', params.status);
  if (params?.currentStep) query = query.eq('current_step', params.currentStep);
  if (params?.role) {
    query = query.or(`desired_role.eq.${params.role},confirmed_role.eq.${params.role}`);
  }
  if (params?.searchTerm?.trim()) {
    const term = escapeOrFilterValue(params.searchTerm.trim());
    query = query.or(
      `full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%,desired_role.ilike.%${term}%`,
    );
  }

  const [appsResult, schedulesResult] = await Promise.all([
    query,
    supabase.from('recruitment_application_latest_schedules_view').select('*'),
  ]);

  if (appsResult.error) {
    throw new Error(
      `Failed to fetch recruitment applications for export: ${appsResult.error.message}`,
    );
  }

  const approvalIds = (appsResult.data ?? [])
    .map((row) =>
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: unknown }).dgroup_approval_id
        : null,
    )
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  const statusMap = new Map<string, string>();
  if (approvalIds.length > 0) {
    const { data: approvals, error: approvalsError } = await supabase
      .from('approval_requests')
      .select('id, status')
      .in('id', approvalIds);
    if (!approvalsError && approvals) {
      for (const appr of approvals) {
        statusMap.set(appr.id, appr.status);
      }
    }
  }

  const schedulesMap = new Map<
    string,
    {
      scheduled_interview_on?: string | null;
      scheduled_orientation_on?: string | null;
      scheduled_observation_on?: string | null;
      scheduled_evaluation_on?: string | null;
      scheduled_operations_onboarding_on?: string | null;
    }
  >();

  if (schedulesResult.data) {
    for (const item of schedulesResult.data) {
      if (item.application_id) {
        schedulesMap.set(item.application_id, item);
      }
    }
  }

  return (appsResult.data ?? []).map((row) => {
    const approvalId =
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: string | null }).dgroup_approval_id
        : null;
    const approvalStatus = approvalId ? (statusMap.get(approvalId) ?? null) : null;
    const parsed = recruitmentApplicationRecordSchema.safeParse({
      ...row,
      dgroup_approval_status: approvalStatus,
    });
    if (!parsed.success) throw new Error('Recruitment application record is invalid');
    return {
      ...normalizeRecruitmentApplication(parsed.data),
      latest_schedules: schedulesMap.get(parsed.data.id) ?? null,
    };
  });
}

export async function saveRecruitmentInterview(
  input: SaveRecruitmentInterviewInput,
): Promise<SaveRecruitmentInterviewResponse> {
  const response = await callSaveRecruitmentInterview(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to save interview form');
  }
  return {
    ...response,
    interview_sheet: normalizeRecruitmentInterviewSheet(response.interview_sheet),
  };
}

export async function saveRecruitmentEvaluation(
  input: SaveRecruitmentEvaluationInput,
): Promise<SaveRecruitmentEvaluationResponse> {
  const response = await callSaveRecruitmentEvaluation(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to save evaluation form');
  }
  return {
    ...response,
    evaluation_sheet: normalizeRecruitmentEvaluationSheet(response.evaluation_sheet),
  };
}

export async function fetchAdminRecruitmentApplicationDetail(
  applicationId: string,
): Promise<RecruitmentApplicationDetail> {
  const [
    applicationResult,
    transactionsResult,
    notesResult,
    interviewSheetsResult,
    evaluationSheetsResult,
  ] = await Promise.all([
    supabase.from('recruitment_applications').select('*').eq('id', applicationId).single(),
    supabase
      .from('recruitment_pipeline_transactions')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false })
      .order('step_number', { ascending: false })
      .order('attempt_number', { ascending: false }),
    supabase
      .from('recruitment_step_notes')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: true }),
    supabase
      .from('recruitment_interview_sheets')
      .select('*')
      .eq('application_id', applicationId)
      .order('attempt_number', { ascending: false }),
    supabase
      .from('recruitment_evaluation_sheets')
      .select('*')
      .eq('application_id', applicationId)
      .order('attempt_number', { ascending: false }),
  ]);

  if (applicationResult.error) {
    throw new Error(`Failed to fetch recruitment application: ${applicationResult.error.message}`);
  }
  if (transactionsResult.error) {
    throw new Error(`Failed to fetch recruitment history: ${transactionsResult.error.message}`);
  }

  const application = recruitmentApplicationRecordSchema.safeParse(applicationResult.data);
  if (!application.success) throw new Error('Recruitment application response is invalid');

  const transactions = (transactionsResult.data ?? []).map((transaction) => {
    const result = recruitmentPipelineTransactionSchema.safeParse(transaction);
    if (!result.success) throw new Error('Recruitment history response is invalid');
    return normalizeRecruitmentPipelineTransaction(result.data);
  });

  const stepNotes: RecruiterNote[] = (notesResult.data ?? []).map((row) =>
    normalizeRecruiterNote({
      id: row.id,
      application_id: row.application_id,
      step_number: row.step_number as RecruitmentStepNumber,
      attempt_number: row.attempt_number,
      transaction_id: row.transaction_id,
      author_id: row.author_id,
      author_name: row.author_name,
      author_role: row.author_role,
      avatar_object_key: row.avatar_object_key,
      content: row.content,
      created_at: row.created_at,
    }),
  );

  let dgroupEndorsement: EndorsementRecord | null = null;
  const dgroupEndorsementHistory: EndorsementRecord[] = [];

  if (application.data.dgroup_approval_id) {
    const { data: approvalsData } = await supabase
      .from('approval_requests')
      .select(
        'id, status, decision_notes, decided_at, decided_by_email, assigned_to_email, created_at, metadata',
      )
      .eq('entity_type', 'recruitment_endorsement')
      .eq('entity_id', application.data.id)
      .order('created_at', { ascending: false });

    let rawList: NonNullable<typeof approvalsData> = [];
    if (Array.isArray(approvalsData)) {
      rawList = approvalsData;
    } else if (approvalsData) {
      rawList = [approvalsData];
    }

    for (const approvalData of rawList) {
      let attestationAnswers: Record<string, unknown> | null = null;
      const rawMeta = approvalData.metadata as Record<string, unknown> | null;
      if (rawMeta && rawMeta.attestation_answers) {
        const rawAnswers = rawMeta.attestation_answers;
        if (typeof rawAnswers === 'object' && rawAnswers !== null) {
          attestationAnswers = rawAnswers as Record<string, unknown>;
        } else if (typeof rawAnswers === 'string') {
          try {
            attestationAnswers = JSON.parse(rawAnswers);
          } catch {
            attestationAnswers = null;
          }
        }
      }

      const overriddenByAdmin = Boolean(rawMeta?.overridden_by_admin);
      const overriddenByEmail =
        typeof rawMeta?.overridden_by_email === 'string' ? rawMeta.overridden_by_email : null;
      const overriddenAt =
        typeof rawMeta?.overridden_at === 'string' ? rawMeta.overridden_at : null;
      const overrideReason =
        typeof rawMeta?.override_reason === 'string' ? rawMeta.override_reason : null;

      dgroupEndorsementHistory.push(
        normalizeEndorsementRecord({
          approval_id: approvalData.id,
          status: approvalData.status as EndorsementRecord['status'],
          decision_notes: approvalData.decision_notes,
          decided_at: approvalData.decided_at,
          decided_by_email: approvalData.decided_by_email,
          assigned_to_email: approvalData.assigned_to_email,
          created_at: approvalData.created_at ?? '',
          attestation_answers: attestationAnswers,
          ...(overriddenByAdmin
            ? {
                overridden_by_admin: true,
                overridden_by_email: overriddenByEmail,
                overridden_at: overriddenAt,
                override_reason: overrideReason,
              }
            : {}),
        }),
      );
    }

    dgroupEndorsement =
      dgroupEndorsementHistory.find((a) => a.approval_id === application.data.dgroup_approval_id) ??
      dgroupEndorsementHistory[0] ??
      null;
  }

  const interviewSheets: RecruitmentInterviewSheet[] = (interviewSheetsResult.data ?? []).flatMap(
    (row) => {
      const parsed = recruitmentInterviewSheetSchema.safeParse(row);
      return parsed.success ? [normalizeRecruitmentInterviewSheet(parsed.data)] : [];
    },
  );

  const evaluationSheets: RecruitmentEvaluationSheet[] = (
    evaluationSheetsResult.data ?? []
  ).flatMap((row) => {
    const parsed = recruitmentEvaluationSheetSchema.safeParse(row);
    return parsed.success ? [normalizeRecruitmentEvaluationSheet(parsed.data)] : [];
  });

  return {
    application: normalizeRecruitmentApplication(application.data),
    transactions,
    step_notes: stepNotes,
    interview_sheets: interviewSheets,
    evaluation_sheets: evaluationSheets,
    dgroup_endorsement: dgroupEndorsement,
    dgroup_endorsement_history: dgroupEndorsementHistory,
  };
}

export async function fetchReviewerUsers(searchTerm = ''): Promise<ReviewerUserItem[]> {
  const trimmed = searchTerm.trim();
  let query = supabase
    .from('users')
    .select('id, full_name, nickname, email, role, avatar_object_key')
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .limit(25);

  if (trimmed) {
    const term = escapeOrFilterValue(trimmed);
    query = query.or(
      `full_name.ilike.%${term}%,nickname.ilike.%${term}%,email.ilike.%${term}%,role.ilike.%${term}%`,
    );
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch reviewer users: ${error.message}`);
  }

  return (data ?? []).map((row) =>
    normalizeReviewerUser({
      id: row.id,
      name: row.nickname ? `${row.full_name} (${row.nickname})` : row.full_name,
      full_name: row.full_name,
      nickname: row.nickname,
      email: row.email,
      role: row.role,
      avatar_object_key: row.avatar_object_key,
    }),
  );
}

export async function fetchReviewerUserById(id: string): Promise<ReviewerUserItem | null> {
  if (!id) return null;
  const { data, error } = await supabase
    .from('users')
    .select('id, full_name, nickname, email, role, avatar_object_key')
    .eq('id', id)
    .maybeSingle();

  if (error || !data) return null;

  return normalizeReviewerUser({
    id: data.id,
    name: data.nickname ? `${data.full_name} (${data.nickname})` : data.full_name,
    full_name: data.full_name,
    nickname: data.nickname,
    email: data.email,
    role: data.role,
    avatar_object_key: data.avatar_object_key,
  });
}

export async function bulkImportRecruitmentApplications(
  rows: RecruitmentImportApplicationPayload[],
): Promise<BulkImportRecruitmentResponse> {
  const response = await callBulkImportRecruitmentApplications({ rows });
  if (!response.success) {
    throw new Error(response.error || 'Failed to import recruitment applications');
  }
  return response;
}

export async function fetchExistingRecruitmentEmails(): Promise<Set<string>> {
  const { data, error } = await supabase.from('recruitment_applications').select('email');

  if (error) {
    logger.warn('Failed to fetch existing recruitment emails for deduplication', error);
    return new Set();
  }

  return new Set((data ?? []).map((row) => row.email.toLowerCase()));
}

export async function startMemberReactivation(
  payload: StartMemberReactivationPayload,
): Promise<StartMemberReactivationResponse> {
  const response = await callStartMemberReactivation(payload);
  if (!response.success) {
    throw new Error(response.error || 'Failed to reactivate member');
  }
  return response;
}

export async function fetchActiveReactivationForMember(
  userId: string,
): Promise<ActiveMemberReactivationSummary | null> {
  if (!userId) return null;

  const { data, error } = await supabase
    .from('recruitment_applications')
    .select('id, application_type, current_step, status, created_at')
    .eq('reactivating_user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.warn('Failed to check active reactivation application for member', error);
    return null;
  }

  return (data ?? null) as ActiveMemberReactivationSummary | null;
}

export async function fetchEligibleOrientationApplicants(): Promise<
  EligibleOrientationApplicant[]
> {
  const { data: applications, error: applicationsError } = await supabase
    .from('recruitment_applications')
    .select(
      'id, full_name, nickname, email, phone, avatar_object_key, current_step, desired_role, confirmed_role, application_type',
    )
    .eq('status', 'active')
    .in('current_step', [2, 3])
    .order('created_at', { ascending: false });

  if (applicationsError) {
    throw new Error(
      `Failed to fetch eligible orientation applicants: ${applicationsError.message}`,
    );
  }

  const rows = applications ?? [];
  if (rows.length === 0) return [];

  const applicationIds = rows.map((row) => row.id);
  const { data: step3Transactions, error: txError } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      'application_id, attempt_number, status, scheduled_at, assigned_reviewer_id, assigned_reviewer_name',
    )
    .in('application_id', applicationIds)
    .eq('step_number', 3)
    .order('attempt_number', { ascending: false });

  if (txError) {
    throw new Error(`Failed to fetch orientation schedules: ${txError.message}`);
  }

  const latestStep3Map = new Map<
    string,
    {
      status: string;
      scheduled_at: string | null;
      assigned_reviewer_id: string | null;
      assigned_reviewer_name: string | null;
    }
  >();

  for (const tx of step3Transactions ?? []) {
    if (!latestStep3Map.has(tx.application_id)) {
      latestStep3Map.set(tx.application_id, tx);
    }
  }

  const eligible: EligibleOrientationApplicant[] = [];
  for (const row of rows) {
    const latestStep3 = latestStep3Map.get(row.id);
    if (latestStep3?.status === 'completed') {
      continue;
    }

    const existingOrientationSchedule =
      latestStep3?.status === 'scheduled' && latestStep3.scheduled_at
        ? {
            scheduledAt: latestStep3.scheduled_at,
            assignedReviewerId: latestStep3.assigned_reviewer_id ?? null,
            assignedReviewerName: latestStep3.assigned_reviewer_name ?? null,
          }
        : null;

    eligible.push(
      normalizeEligibleOrientationApplicant({
        id: row.id,
        full_name: row.full_name,
        nickname: row.nickname,
        email: row.email,
        phone: row.phone,
        avatar_object_key: row.avatar_object_key,
        current_step: row.current_step as RecruitmentStepNumber,
        desired_role: row.desired_role as EligibleOrientationApplicant['desired_role'],
        confirmed_role: (row.confirmed_role ??
          null) as EligibleOrientationApplicant['confirmed_role'],
        application_type: (row.application_type ??
          undefined) as EligibleOrientationApplicant['application_type'],
        existingOrientationSchedule,
      }),
    );
  }

  return eligible;
}

export async function batchScheduleOrientation(
  input: BatchScheduleOrientationInput,
): Promise<BatchScheduleOrientationResponse> {
  const response = await callBatchScheduleOrientation(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to schedule orientation');
  }
  return response;
}

export async function fetchBatchCompletableApplicants(
  stepNumber: BatchCompletableStepNumber,
): Promise<BatchCompletableApplicant[]> {
  const eligibleCurrentSteps = stepNumber === 3 ? [2, 3] : [stepNumber];

  const { data: applications, error: applicationsError } = await supabase
    .from('recruitment_applications')
    .select(
      'id, full_name, nickname, email, phone, avatar_object_key, current_step, desired_role, confirmed_role, application_type, dgroup_approval_id',
    )
    .eq('status', 'active')
    .in('current_step', eligibleCurrentSteps)
    .order('created_at', { ascending: false });

  if (applicationsError) {
    throw new Error(
      `Failed to fetch scheduled applicants for Step ${stepNumber}: ${applicationsError.message}`,
    );
  }

  const rows = applications ?? [];
  if (rows.length === 0) return [];

  const applicationIds = rows.map((row) => row.id);
  const { data: stepTransactions, error: txError } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      'id, application_id, attempt_number, status, scheduled_at, assigned_reviewer_id, assigned_reviewer_name',
    )
    .in('application_id', applicationIds)
    .eq('step_number', stepNumber)
    .order('attempt_number', { ascending: false });

  if (txError) {
    throw new Error(`Failed to fetch scheduled sessions: ${txError.message}`);
  }

  const latestStepTxMap = new Map<
    string,
    {
      id: string;
      attempt_number: number;
      status: string;
      scheduled_at: string | null;
      assigned_reviewer_id: string | null;
      assigned_reviewer_name: string | null;
    }
  >();

  for (const tx of stepTransactions ?? []) {
    if (!latestStepTxMap.has(tx.application_id)) {
      latestStepTxMap.set(tx.application_id, tx);
    }
  }

  const approvalStatusMap = new Map<string, string>();
  if (stepNumber === 4) {
    const approvalIds = rows
      .map((row) => row.dgroup_approval_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (approvalIds.length > 0) {
      const { data: approvals } = await supabase
        .from('approval_requests')
        .select('id, status')
        .in('id', approvalIds);
      for (const appr of approvals ?? []) {
        approvalStatusMap.set(appr.id, appr.status);
      }
    }
  }

  const completable: BatchCompletableApplicant[] = [];
  for (const row of rows) {
    const latestTx = latestStepTxMap.get(row.id);
    if (!latestTx || latestTx.status !== 'scheduled') {
      continue;
    }

    completable.push(
      normalizeBatchCompletableApplicant({
        id: row.id,
        full_name: row.full_name,
        nickname: row.nickname,
        email: row.email,
        phone: row.phone,
        avatar_object_key: row.avatar_object_key,
        current_step: row.current_step as RecruitmentStepNumber,
        desired_role: row.desired_role as BatchCompletableApplicant['desired_role'],
        confirmed_role: (row.confirmed_role ?? null) as BatchCompletableApplicant['confirmed_role'],
        application_type: (row.application_type ??
          undefined) as BatchCompletableApplicant['application_type'],
        dgroup_approval_status: row.dgroup_approval_id
          ? (approvalStatusMap.get(row.dgroup_approval_id) ?? null)
          : null,
        scheduledSession: {
          transactionId: latestTx.id,
          attemptNumber: latestTx.attempt_number,
          scheduledAt: latestTx.scheduled_at,
          assignedReviewerId: latestTx.assigned_reviewer_id ?? null,
          assignedReviewerName: latestTx.assigned_reviewer_name ?? null,
        },
      }),
    );
  }

  return completable;
}

export async function batchCompleteRecruitmentStep(
  input: BatchCompleteRecruitmentStepInput,
): Promise<BatchCompleteRecruitmentStepResponse> {
  const response = await callBatchCompleteRecruitmentStep(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to mark step complete');
  }
  return response;
}

export async function fetchMyRecruitmentAssignments(): Promise<MyRecruitmentAssignment[]> {
  const { data, error } = await supabase.rpc('list_my_recruitment_assignments');
  if (error) {
    throw new Error(`Failed to fetch your assignments: ${error.message}`);
  }
  return (Array.isArray(data) ? data : []).map((row) =>
    normalizeMyRecruitmentAssignment(row as unknown as MyRecruitmentAssignment),
  );
}

export async function fetchMyRecruitmentAssignmentDetail(
  applicationId: string,
): Promise<MyRecruitmentAssignmentDetail> {
  const { data, error } = await supabase.rpc('get_my_recruitment_assignment_detail', {
    p_application_id: applicationId,
  });
  if (error) {
    throw new Error(`Failed to fetch assignment details: ${error.message}`);
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Assignment detail response is invalid');
  }

  const raw = data as Record<string, unknown>;
  const applicationParsed = recruitmentApplicationRecordSchema.safeParse(raw.application);
  if (!applicationParsed.success) {
    throw new Error('Recruitment application response is invalid');
  }

  const rawTransactions = Array.isArray(raw.transactions) ? raw.transactions : [];
  const transactions = rawTransactions.map((tx) => {
    const parsed = recruitmentPipelineTransactionSchema.safeParse(tx);
    if (!parsed.success) {
      throw new Error('Recruitment history response is invalid');
    }
    return normalizeRecruitmentPipelineTransaction(parsed.data);
  });

  const rawNotes = Array.isArray(raw.step_notes) ? raw.step_notes : [];
  const stepNotes: RecruiterNote[] = rawNotes.map((item) => {
    const row = item as Record<string, unknown>;
    return normalizeRecruiterNote({
      id: String(row.id),
      application_id: String(row.application_id),
      step_number: Number(row.step_number) as RecruitmentStepNumber,
      attempt_number: Number(row.attempt_number ?? 1),
      transaction_id: typeof row.transaction_id === 'string' ? row.transaction_id : null,
      author_id: typeof row.author_id === 'string' ? row.author_id : null,
      author_name: String(row.author_name ?? 'Recruitment Reviewer'),
      author_role: typeof row.author_role === 'string' ? row.author_role : null,
      avatar_object_key: typeof row.avatar_object_key === 'string' ? row.avatar_object_key : null,
      content: String(row.content ?? ''),
      created_at: String(row.created_at ?? ''),
    });
  });

  const surveyQuestions = (
    Array.isArray(raw.survey_questions) ? raw.survey_questions : []
  ) as SurveyQuestionItem[];

  const interviewTemplateParsed = raw.interview_template
    ? interviewTemplateSchema.safeParse(raw.interview_template)
    : null;
  const interviewTemplate = interviewTemplateParsed?.success ? interviewTemplateParsed.data : null;

  const rawInterviewSheets = Array.isArray(raw.interview_sheets) ? raw.interview_sheets : [];
  const interviewSheets: RecruitmentInterviewSheet[] = rawInterviewSheets.flatMap((row) => {
    const parsed = recruitmentInterviewSheetSchema.safeParse(row);
    return parsed.success ? [normalizeRecruitmentInterviewSheet(parsed.data)] : [];
  });

  const evaluationTemplatesParsed = raw.evaluation_templates
    ? evaluationTemplatesMapSchema.safeParse(raw.evaluation_templates)
    : null;
  const evaluationTemplates = evaluationTemplatesParsed?.success
    ? evaluationTemplatesParsed.data
    : null;

  const rawEvaluationSheets = Array.isArray(raw.evaluation_sheets) ? raw.evaluation_sheets : [];
  const evaluationSheets: RecruitmentEvaluationSheet[] = rawEvaluationSheets.flatMap((row) => {
    const parsed = recruitmentEvaluationSheetSchema.safeParse(row);
    return parsed.success ? [normalizeRecruitmentEvaluationSheet(parsed.data)] : [];
  });

  const dgroupEndorsement =
    raw.dgroup_endorsement && typeof raw.dgroup_endorsement === 'object'
      ? normalizeEndorsementRecord(raw.dgroup_endorsement as EndorsementRecord)
      : null;

  const assignedSteps = (Array.isArray(raw.assigned_steps) ? raw.assigned_steps : [])
    .map((step) => Number(step))
    .filter((step) => Number.isInteger(step) && step >= 1 && step <= 9) as RecruitmentStepNumber[];

  return {
    application: normalizeRecruitmentApplication(applicationParsed.data),
    transactions,
    step_notes: stepNotes,
    interview_sheets: interviewSheets,
    interview_template: interviewTemplate,
    evaluation_sheets: evaluationSheets,
    evaluation_templates: evaluationTemplates,
    dgroup_endorsement: dgroupEndorsement,
    survey_questions: surveyQuestions,
    assigned_steps: assignedSteps,
  };
}

const COACHING_STEP_NUMBERS: readonly RecruitmentStepNumber[] = [2, 3, 4, 5, 6];
const ACTIVE_COACH_STATUSES = new Set(['scheduled', 'in_progress', 'completed']);

function isLegacyApplication(transactions: RecruitmentPipelineTransaction[]): boolean {
  return transactions.some((tx) => (tx.notes ?? '').toLowerCase().includes('migrated from legacy'));
}

export async function fetchAdminRecruitmentOverridesPage(params: {
  offset: number;
  pageSize: number;
  searchTerm?: string;
  status?: RecruitmentApplication['status'];
  currentStep?: number;
  quickFilter?: RecruitmentOverridesQuickFilter;
}): Promise<{ rows: RecruitmentOverrideRowItem[]; count: number | null }> {
  const { offset, pageSize, searchTerm, status, currentStep, quickFilter = 'all' } = params;

  let constrainedIds: string[] | null = null;

  if (quickFilter === 'missing_coach') {
    const { data: missingCoachRows, error: missingCoachError } = await supabase
      .from('recruitment_pipeline_transactions')
      .select('application_id')
      .in('step_number', [...COACHING_STEP_NUMBERS])
      .in('status', ['scheduled', 'in_progress', 'completed'])
      .is('assigned_reviewer_id', null);

    if (missingCoachError) {
      throw new Error(`Failed to filter missing coach assignments: ${missingCoachError.message}`);
    }

    constrainedIds = Array.from(new Set((missingCoachRows ?? []).map((row) => row.application_id)));
    if (constrainedIds.length === 0) {
      return { rows: [], count: 0 };
    }
  } else if (quickFilter === 'legacy') {
    const { data: legacyTxRows, error: legacyTxError } = await supabase
      .from('recruitment_pipeline_transactions')
      .select('application_id')
      .ilike('notes', '%Migrated from legacy%');

    if (legacyTxError) {
      throw new Error(`Failed to filter legacy recruitment records: ${legacyTxError.message}`);
    }

    constrainedIds = Array.from(new Set((legacyTxRows ?? []).map((row) => row.application_id)));
    if (constrainedIds.length === 0) {
      return { rows: [], count: 0 };
    }
  }

  let query = supabase
    .from('recruitment_applications')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (constrainedIds) {
    query = query.in('id', constrainedIds);
  }
  if (status) {
    query = query.eq('status', status);
  }
  if (currentStep) {
    query = query.eq('current_step', currentStep);
  }
  if (searchTerm?.trim()) {
    const term = escapeOrFilterValue(searchTerm.trim());
    query = query.or(
      `full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%,desired_role.ilike.%${term}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) {
    throw new Error(`Failed to fetch recruitment override records: ${error.message}`);
  }

  const approvalIds = (data ?? [])
    .map((row) =>
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: unknown }).dgroup_approval_id
        : null,
    )
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  const approvalStatusMap = new Map<string, string>();
  if (approvalIds.length > 0) {
    const { data: approvals, error: approvalsError } = await supabase
      .from('approval_requests')
      .select('id, status')
      .in('id', approvalIds);
    if (!approvalsError && approvals) {
      for (const appr of approvals) {
        approvalStatusMap.set(appr.id, appr.status);
      }
    }
  }

  const applications: RecruitmentApplication[] = (data ?? []).map((row) => {
    const approvalId =
      typeof row === 'object' && row !== null && 'dgroup_approval_id' in row
        ? (row as { dgroup_approval_id?: string | null }).dgroup_approval_id
        : null;
    const approvalStatus = approvalId ? (approvalStatusMap.get(approvalId) ?? null) : null;
    const parsed = recruitmentApplicationRecordSchema.safeParse({
      ...row,
      dgroup_approval_status: approvalStatus,
    });
    if (!parsed.success) {
      throw new Error('Recruitment application response is invalid');
    }
    return normalizeRecruitmentApplication(parsed.data);
  });

  if (applications.length === 0) {
    return { rows: [], count: count ?? 0 };
  }

  const applicationIds = applications.map((app) => app.id);
  const { data: txData, error: txError } = await supabase
    .from('recruitment_pipeline_transactions')
    .select('*')
    .in('application_id', applicationIds)
    .order('step_number', { ascending: true })
    .order('attempt_number', { ascending: false });

  if (txError) {
    throw new Error(`Failed to fetch recruitment step transactions: ${txError.message}`);
  }

  const txByAppId = new Map<string, RecruitmentPipelineTransaction[]>();
  for (const rawTx of txData ?? []) {
    const parsedTx = recruitmentPipelineTransactionSchema.safeParse(rawTx);
    if (!parsedTx.success) continue;
    const normalized = normalizeRecruitmentPipelineTransaction(parsedTx.data);
    const list = txByAppId.get(normalized.application_id) ?? [];
    list.push(normalized);
    txByAppId.set(normalized.application_id, list);
  }

  const rows: RecruitmentOverrideRowItem[] = applications.map((application) => {
    const appTxs = txByAppId.get(application.id) ?? [];
    const latestTransactionsByStep: Partial<
      Record<RecruitmentStepNumber, RecruitmentPipelineTransaction>
    > = {};

    for (const tx of appTxs) {
      const stepNum = tx.step_number as RecruitmentStepNumber;
      if (!latestTransactionsByStep[stepNum]) {
        latestTransactionsByStep[stepNum] = tx;
      }
    }

    const missingCoachSteps = COACHING_STEP_NUMBERS.filter((stepNum) => {
      const tx = latestTransactionsByStep[stepNum];
      return Boolean(tx && ACTIVE_COACH_STATUSES.has(tx.status) && !tx.assigned_reviewer_id);
    });

    return {
      application,
      latestTransactionsByStep,
      missingCoachSteps,
      isLegacyImport: isLegacyApplication(appTxs),
    };
  });

  return { rows, count };
}

export async function overrideRecruitmentDetails(
  input: OverrideRecruitmentDetailsInput,
): Promise<OverrideRecruitmentDetailsResponse> {
  const response = await callOverrideRecruitmentDetails(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to override recruitment details');
  }
  return response;
}
