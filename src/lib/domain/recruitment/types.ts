import type { DynamicFieldLike } from '@/lib/domain/dynamic-fields';

import {
  RECRUITMENT_CATEGORIES,
  RECRUITMENT_ROLES,
  RECRUITMENT_SERVICE_SLOTS,
  RECRUITMENT_STEPS,
} from './constants';

export type RecruitmentRole = (typeof RECRUITMENT_ROLES)[number];
export type RecruitmentCategory = (typeof RECRUITMENT_CATEGORIES)[number];
export type RecruitmentServiceSlot = (typeof RECRUITMENT_SERVICE_SLOTS)[number];
export type RecruitmentStepNumber = (typeof RECRUITMENT_STEPS)[number]['stepNumber'];
export type RecruitmentStepKey = (typeof RECRUITMENT_STEPS)[number]['key'];
export type RecruitmentApplicationStatus =
  | 'active'
  | 'archived'
  | 'on_hold'
  | 'deployed'
  | 'declined'
  | 'withdrawn';
export type RecruitmentStageStatus =
  | 'locked'
  | 'pending'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'on_hold'
  | 'archived'
  | 'declined';
export type RecruitmentSurveyAnswer = 'true' | 'false';

export type RecruitmentApplicationType =
  | 'new'
  | 'reactivation_orientation'
  | 'reactivation_full'
  | 'role_upgrade';

export type RecruitmentReactivationRules = {
  orientation_sundays_threshold: number;
  full_recruitment_sundays_threshold: number;
};

export type RecruitmentEligibilityRules = {
  min_age: number;
  max_age: number;
  requires_glc1_completed: boolean;
  min_dgroup_months: number;
};

export type SurveyQuestionItem = DynamicFieldLike & {
  correct_answer: RecruitmentSurveyAnswer;
  explanation?: string;
};

export type EndorsementQuestionItem = DynamicFieldLike;

export type InterviewProfileRefKey =
  | 'glc1_status'
  | 'other_ministries'
  | 'dgroup_member'
  | 'dgroup_consistent'
  | 'life_stage'
  | 'occupation'
  | 'ccf_member_since';

export type InterviewChecklistItem = {
  item_key: string;
  label: string;
  group_label?: string | null;
  help_text?: string | null;
  profile_ref_key?: InterviewProfileRefKey | null;
  is_active: boolean;
  display_order: number;
};

export type InterviewQuestionItem = {
  question_key: string;
  prompt: string;
  help_text?: string | null;
  profile_ref_key?: InterviewProfileRefKey | null;
  roles_only?: string[] | null;
  methods_options?: string[] | null;
  is_active: boolean;
  display_order: number;
};

export type InterviewTemplateConfig = {
  guidance_notes: string[];
  checklist_items: InterviewChecklistItem[];
  interview_questions: InterviewQuestionItem[];
  ending_note: string;
};

export type InterviewChecklistResponse = {
  answer: 'yes' | 'no' | null;
  remarks: string;
};

export type InterviewQuestionResponse = {
  notes: string;
  selected_methods?: string[];
};

export type InterviewRecommendation = 'recommended' | 'needs_follow_up' | 'not_recommended';

export type RecruitmentInterviewSheetStatus = 'draft' | 'submitted';

export type RecruitmentInterviewSheet = {
  id: string;
  application_id: string;
  attempt_number: number;
  status: RecruitmentInterviewSheetStatus;
  interviewer_user_id: string | null;
  interviewer_name: string;
  interview_date: string | null;
  checklist_responses: Record<string, InterviewChecklistResponse>;
  question_responses: Record<string, InterviewQuestionResponse>;
  show_role_specific_sections: boolean;
  recommendation: InterviewRecommendation | null;
  overall_remarks: string | null;
  template_snapshot?: InterviewTemplateConfig | null;
  submitted_at: string | null;
  submitted_by: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

export type SaveRecruitmentInterviewInput = {
  application_id: string;
  attempt_number: number;
  mode: 'draft' | 'submit';
  interviewer_name: string;
  interview_date: string | null;
  checklist_responses: Record<string, InterviewChecklistResponse>;
  question_responses: Record<string, InterviewQuestionResponse>;
  show_role_specific_sections: boolean;
  recommendation: InterviewRecommendation | null;
  overall_remarks: string | null;
};

export type SaveRecruitmentInterviewResponse = {
  success: boolean;
  interview_sheet: RecruitmentInterviewSheet;
  error?: string;
};

export type EvaluationMetadataField = {
  field_key: string;
  label: string;
  field_type: 'text' | 'number' | 'textarea' | 'multi_select' | 'checkbox';
  placeholder?: string | null;
  options?: string[];
  default_values?: string[];
  is_required: boolean;
  is_active: boolean;
  display_order: number;
};

export type EvaluationRatingScaleItem = {
  value: number;
  label: string;
  description: string;
};

export type EvaluationRecommendation =
  | 'passed'
  | 're_evaluate'
  | 're_train'
  | 'trial_assignment'
  | 'fail';

export type EvaluationRecommendationBand = {
  code: EvaluationRecommendation;
  short_code: string;
  label: string;
  min_score: number;
  max_score: number;
};

export type EvaluationCriterionItem = {
  item_key: string;
  label: string;
  help_text?: string | null;
  is_active: boolean;
  display_order: number;
};

export type EvaluationSectionVisibilityRule = {
  field_key: string;
  includes_any: string[];
};

export type EvaluationSectionConfig = {
  section_key: string;
  roman_numeral: string;
  title: string;
  allow_na: boolean;
  is_active: boolean;
  display_order: number;
  visible_when_metadata?: EvaluationSectionVisibilityRule | null;
  items: EvaluationCriterionItem[];
};

export type EvaluationTemplateConfig = {
  title: string;
  guidance_notes: string[];
  metadata_fields: EvaluationMetadataField[];
  rating_scale: EvaluationRatingScaleItem[];
  recommendation_bands: EvaluationRecommendationBand[];
  sections: EvaluationSectionConfig[];
};

export type EvaluationTemplatesMap = Record<string, EvaluationTemplateConfig>;

export type EvaluationCriterionRatingValue = 1 | 2 | 3 | 4 | 'NA' | null;

export type EvaluationMetadataValue = string | number | boolean | string[] | null;

export type RecruitmentEvaluationSheetStatus = 'draft' | 'submitted';

export type RecruitmentEvaluationSheet = {
  id: string;
  application_id: string;
  attempt_number: number;
  role: string;
  status: RecruitmentEvaluationSheetStatus;
  evaluator_user_id: string | null;
  evaluator_name: string;
  evaluation_date: string | null;
  metadata_responses: Record<string, EvaluationMetadataValue>;
  criterion_ratings: Record<string, EvaluationCriterionRatingValue>;
  total_score: number | null;
  rated_items_count: number;
  computed_rating: number | null;
  computed_recommendation: EvaluationRecommendation | null;
  recommendation: EvaluationRecommendation | null;
  comments: string | null;
  template_snapshot?: EvaluationTemplateConfig | null;
  submitted_at: string | null;
  submitted_by: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

export type SaveRecruitmentEvaluationInput = {
  application_id: string;
  attempt_number: number;
  role?: string;
  mode: 'draft' | 'submit';
  evaluator_name: string;
  evaluation_date: string | null;
  metadata_responses: Record<string, EvaluationMetadataValue>;
  criterion_ratings: Record<string, EvaluationCriterionRatingValue>;
  recommendation: EvaluationRecommendation | null;
  comments: string | null;
};

export type SaveRecruitmentEvaluationResponse = {
  success: boolean;
  evaluation_sheet: RecruitmentEvaluationSheet;
  error?: string;
};

export type RecruitmentSettings = {
  id: 1;
  is_recruitment_open: boolean;
  eligibility_rules: RecruitmentEligibilityRules;
  reactivation_rules?: RecruitmentReactivationRules;
  vmt_registration_url: string;
  orientation_instructions: string;
  survey_questions: SurveyQuestionItem[];
  endorsement_questions: EndorsementQuestionItem[];
  categories?: string[];
  role_overview_intro?: string;
  role_responsibilities?: Record<string, string>;
  privacy_waiver_notice?: string;
  applicant_attestation?: string[];
  applicant_attestation_confirmation?: string;
  interview_template?: InterviewTemplateConfig;
  evaluation_templates?: EvaluationTemplatesMap;
  updated_at: string;
};

export type RecruitmentApplicationStatusData = {
  id: string;
  auth_user_id: string | null;
  email: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  full_name: string;
  nickname: string;
  phone: string;
  date_of_birth: string;
  gender: 'Male' | 'Female';
  life_stage: string;
  avatar_object_key: string | null;
  desired_role: RecruitmentRole;
  confirmed_role: RecruitmentRole | null;
  personal_details: {
    wedding_anniversary?: string | null;
    occupation: string;
    company_name?: string | null;
  };
  emergency_contact: {
    name: string;
    phone: string;
    relation: string;
  };
  application_history: {
    is_first_time_applicant: boolean;
    previous_application_notes?: string | null;
  };
  spiritual_background: {
    ccf_member_since: string;
    other_ministries?: string | null;
    glc1_status: 'Completed' | 'Ongoing' | 'None';
    glc2_status: 'Completed' | 'Ongoing' | 'None';
  };
  dgroup_info: {
    is_constant_attendee: boolean;
    member_since: string;
    leader_name: string;
    leader_email: string;
    leader_phone: string;
    is_dgroup_leader: boolean;
    leader_since?: string | null;
    dgroup_member_count?: number | null;
  };
  applicant_attested_at: string;
  survey_answers: Record<string, RecruitmentSurveyAnswer>;
  survey_score: number;
  survey_total: number;
  current_step: RecruitmentStepNumber;
  status: RecruitmentApplicationStatus;
  dgroup_approval_id: string | null;
  dgroup_approval_status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | string | null;
  vmt_registered: boolean;
  ccf_vmt_id: string | null;
  ccf_vmt_date: string | null;
  vmt_registered_at: string | null;
  vmt_verified_by: string | null;
  service_commitments: ApplicantCommitments;
  assigned_rfid_member_id: string | null;
  access_token?: string;
  application_type?: RecruitmentApplicationType;
  reactivating_user_id?: string | null;
  source_member_role?: string | null;
  promoted_user_id: string | null;
  deployed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RecruitmentApplication = RecruitmentApplicationStatusData;

export type RecruitmentPipelineTransaction = {
  id: string;
  application_id: string;
  step_number: RecruitmentStepNumber;
  step_key: RecruitmentStepKey;
  attempt_number: number;
  transaction_type:
    | 'scheduled'
    | 'rescheduled'
    | 'completed'
    | 'repeated_step'
    | 'returned_to_observation'
    | 'returned_to_interview'
    | 'skipped'
    | 'on_hold'
    | 'archived'
    | 'restored'
    | 'declined';
  from_step: RecruitmentStepNumber | null;
  to_step: RecruitmentStepNumber | null;
  status: RecruitmentStageStatus;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  rubric_data: Record<string, unknown>;
  notes: string | null;
  applicant_visible_notes: string | null;
  created_by_user_id: string | null;
  created_at: string;
};

export type ApplicantCommitments = Partial<
  Record<
    'first_sunday' | 'second_sunday' | 'third_sunday' | 'fourth_sunday' | 'fifth_sunday',
    RecruitmentServiceSlot[]
  >
>;

export type ApplicantRecruitmentView = Pick<
  RecruitmentApplicationStatusData,
  | 'id'
  | 'email'
  | 'first_name'
  | 'last_name'
  | 'full_name'
  | 'nickname'
  | 'avatar_object_key'
  | 'desired_role'
  | 'assigned_rfid_member_id'
  | 'deployed_at'
  | 'current_step'
  | 'status'
  | 'confirmed_role'
  | 'application_type'
  | 'source_member_role'
  | 'vmt_registered'
  | 'service_commitments'
> & {
  dgroup_approval_status: string | null;
  dgroup_leader_name: string;
  transactions: ApplicantRecruitmentTimelineItem[];
};

export type RecruitmentApplicationByTokenResult =
  | { expired: true; status: RecruitmentApplication['status'] }
  | ({ expired: false } & ApplicantRecruitmentView);

export type ApplicantRecruitmentTimelineItem = Pick<
  RecruitmentPipelineTransaction,
  | 'step_number'
  | 'step_key'
  | 'attempt_number'
  | 'status'
  | 'transaction_type'
  | 'scheduled_at'
  | 'completed_at'
  | 'assigned_reviewer_name'
  | 'applicant_visible_notes'
  | 'created_at'
>;

export type RecruiterNote = {
  id: string;
  application_id: string;
  step_number: RecruitmentStepNumber;
  attempt_number: number;
  transaction_id?: string | null;
  author_id?: string | null;
  author_name: string;
  author_role?: string | null;
  avatar_object_key?: string | null;
  content: string;
  created_at: string;
};

export type EndorsementRecord = {
  approval_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decision_notes?: string | null;
  decided_at?: string | null;
  decided_by_email?: string | null;
  assigned_to_email?: string | null;
  created_at?: string | null;
  attestation_answers?: Record<string, unknown> | null;
  overridden_by_admin?: boolean;
  overridden_by_email?: string | null;
  overridden_at?: string | null;
  override_reason?: string | null;
};

export type RecruitmentApplicationDetail = {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  step_notes: RecruiterNote[];
  interview_sheets?: RecruitmentInterviewSheet[];
  evaluation_sheets?: RecruitmentEvaluationSheet[];
  dgroup_endorsement?: EndorsementRecord | null;
  dgroup_endorsement_history?: EndorsementRecord[];
};

export type PublicRecruitmentConfig = {
  is_recruitment_open: boolean;
  eligibility_rules: RecruitmentEligibilityRules;
  reactivation_rules?: RecruitmentReactivationRules;
  vmt_registration_url: string;
  orientation_instructions: string;
  survey_questions: DynamicFieldLike[];
  categories?: string[];
  role_overview_intro?: string;
  role_responsibilities?: Record<string, string>;
  privacy_waiver_notice?: string;
  applicant_attestation?: string[];
  applicant_attestation_confirmation?: string;
};

export type RecruitmentEndorsementReviewDetails = {
  id: string;
  full_name: string;
  nickname: string;
  desired_role: RecruitmentRole;
  created_at: string;
  avatar_object_key?: string | null;
  endorsement_questions: EndorsementQuestionItem[];
  attestation_answers: Record<string, unknown>;
};

export type ReviewerUserItem = {
  id: string;
  name: string;
  full_name: string;
  nickname: string | null;
  email: string | null;
  role: string | null;
  gender?: 'Male' | 'Female' | null;
  avatar_object_key: string | null;
};

// ============================================================================
// Repository & Edge Function Boundary Types
// ============================================================================

export type RecruitmentEdgeResponse = {
  success: boolean;
  message?: string;
  error?: string;
  error_code?: string;
  application_id?: string;
  avatar_object_key?: string | null;
  current_step?: number;
  already_completed?: boolean;
  settings?: unknown;
};

export type DeployRecruitmentApplicantResponse = RecruitmentEdgeResponse & {
  user_id?: string;
  member_id?: string;
  deployed_role?: string;
  already_deployed?: boolean;
};

export type BulkImportRecruitmentResponse = {
  success: boolean;
  inserted_count: number;
  skipped_count: number;
  total_count: number;
  error?: string;
};

export type StartMemberReactivationPayload = {
  user_id: string;
  mode: 'orientation' | 'bypass';
  bypass_reason?: string;
};

export type StartMemberReactivationResponse = {
  success: boolean;
  mode?: 'orientation' | 'bypass';
  application_id?: string;
  already_exists?: boolean;
  user_id?: string;
  sundays_inactive?: number;
  policy_tier?: 'direct' | 'orientation_only' | 'full_recruitment';
  error?: string;
};

export type ActiveMemberReactivationSummary = {
  id: string;
  application_type: RecruitmentApplicationType;
  current_step: RecruitmentStepNumber;
  status: RecruitmentApplication['status'];
  created_at: string;
};

export type EligibleOrientationSchedule = {
  scheduledAt: string;
  assignedReviewerId: string | null;
  assignedReviewerName: string | null;
};

export type EligibleOrientationApplicant = {
  id: string;
  full_name: string;
  nickname: string;
  email: string;
  phone: string;
  avatar_object_key: string | null;
  current_step: RecruitmentStepNumber;
  desired_role: RecruitmentRole;
  confirmed_role: RecruitmentRole | null;
  application_type?: RecruitmentApplicationType;
  existingOrientationSchedule: EligibleOrientationSchedule | null;
};

export type BatchScheduleOrientationInput = {
  application_ids: string[];
  scheduled_at: string;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_name?: string | null;
};

export type BatchScheduleOrientationFailedItem = {
  application_id: string;
  full_name: string | null;
  error: string;
};

export type BatchScheduleOrientationResponse = {
  success: boolean;
  scheduled_count: number;
  rescheduled_count: number;
  scheduled_application_ids: string[];
  failed: BatchScheduleOrientationFailedItem[];
  error?: string;
};

export type BatchCompletableStepNumber = 2 | 3 | 4 | 5 | 6;

export type BatchCompletableApplicant = {
  id: string;
  full_name: string;
  nickname: string;
  email: string;
  phone: string;
  avatar_object_key: string | null;
  current_step: RecruitmentStepNumber;
  desired_role: RecruitmentRole;
  confirmed_role: RecruitmentRole | null;
  application_type?: RecruitmentApplicationType;
  dgroup_approval_status: string | null;
  scheduledSession: {
    transactionId: string;
    attemptNumber: number;
    scheduledAt: string | null;
    assignedReviewerId: string | null;
    assignedReviewerName: string | null;
  };
};

export type BatchCompleteReviewerAssignment = {
  reviewer_id: string | null;
  reviewer_name: string | null;
};

export type BatchCompleteRecruitmentStepInput = {
  step_number: BatchCompletableStepNumber;
  application_ids: string[];
  reviewer_assignments?: Record<string, BatchCompleteReviewerAssignment>;
  notes?: string | null;
  override_endorsement_gate?: boolean;
};

export type BatchCompleteRecruitmentStepFailedItem = {
  application_id: string;
  full_name: string | null;
  error: string;
};

export type BatchCompleteRecruitmentStepResponse = {
  success: boolean;
  completed_count: number;
  completed_application_ids: string[];
  failed: BatchCompleteRecruitmentStepFailedItem[];
  error?: string;
};

export type MyRecruitmentAssignmentBucket = 'upcoming' | 'completed';

export type MyRecruitmentAssignment = {
  transaction_id: string;
  application_id: string;
  step_number: BatchCompletableStepNumber;
  step_key: RecruitmentStepKey;
  attempt_number: number;
  transaction_status: RecruitmentStageStatus;
  assignment_bucket: MyRecruitmentAssignmentBucket;
  scheduled_at: string | null;
  completed_at: string | null;
  assigned_reviewer_name: string | null;
  applicant_full_name: string;
  applicant_nickname: string;
  applicant_email: string;
  applicant_phone: string;
  applicant_avatar_object_key: string | null;
  desired_role: RecruitmentRole;
  confirmed_role: RecruitmentRole | null;
  application_status: RecruitmentApplicationStatus;
  current_step: RecruitmentStepNumber;
  application_type: RecruitmentApplicationType | null;
  survey_score: number;
  survey_total: number;
  notes_count: number;
};

export type MyRecruitmentAssignmentDetail = RecruitmentApplicationDetail & {
  survey_questions: SurveyQuestionItem[];
  interview_template?: InterviewTemplateConfig | null;
  evaluation_templates?: EvaluationTemplatesMap | null;
  assigned_steps: RecruitmentStepNumber[];
};

export type RecruitmentOverridesQuickFilter = 'all' | 'missing_coach' | 'legacy';

export type RecruitmentOverrideRowItem = {
  application: RecruitmentApplication;
  latestTransactionsByStep: Partial<Record<RecruitmentStepNumber, RecruitmentPipelineTransaction>>;
  missingCoachSteps: RecruitmentStepNumber[];
  isLegacyImport: boolean;
};

export type OverrideRecruitmentStepInput = {
  step_number: RecruitmentStepNumber;
  status: RecruitmentStageStatus;
  scheduled_at?: string | null;
  completed_at?: string | null;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_name?: string | null;
  notes?: string | null;
};

export type OverrideRecruitmentDetailsInput = {
  application_id: string;
  override_reason: string;
  application_updates?: {
    status?: RecruitmentApplicationStatus;
    current_step?: RecruitmentStepNumber;
    desired_role?: RecruitmentRole;
    confirmed_role?: RecruitmentRole | null;
  };
  step_overrides?: OverrideRecruitmentStepInput[];
};

export type OverrideRecruitmentDetailsResponse = {
  success: boolean;
  application_id: string;
  updated_application: boolean;
  overridden_steps: number[];
  error?: string;
};
