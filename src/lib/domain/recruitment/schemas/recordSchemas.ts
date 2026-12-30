import { z } from 'zod';

import { RECRUITMENT_ROLES } from '../constants';
import { evaluationTemplatesMapSchema } from './evaluationSchemas';
import { interviewTemplateSchema } from './interviewSchemas';
import {
  commitmentsShapeSchema,
  dateSchema,
  dynamicFieldSchema,
  eligibilityRulesSchema,
  endorsementQuestionBankSchema,
  monthYearSchema,
  publicSurveyQuestionBankSchema,
  reactivationRulesSchema,
  recruitmentApplicationStatusSchema,
  recruitmentApplicationTypeSchema,
  recruitmentStageStatusSchema,
  recruitmentStepKeySchema,
  recruitmentStepNumberSchema,
  surveyQuestionBankSchema,
  timestampSchema,
} from './primitives';

export const recruitmentSettingsSchema = z.object({
  is_recruitment_open: z.boolean(),
  eligibility_rules: eligibilityRulesSchema,
  reactivation_rules: reactivationRulesSchema.optional(),
  vmt_registration_url: z.string().trim().url().or(z.literal('')),
  orientation_instructions: z.string().trim().max(5000),
  survey_questions: surveyQuestionBankSchema,
  endorsement_questions: endorsementQuestionBankSchema,
  categories: z.array(z.string().trim().min(1).max(64)).min(1).optional(),
  role_overview_intro: z.string().trim().max(2000).optional(),
  role_responsibilities: z.record(z.string().trim().min(1), z.string().max(4000)).optional(),
  privacy_waiver_notice: z.string().trim().max(5000).optional(),
  applicant_attestation: z.array(z.string().trim().min(1).max(1000)).optional(),
  applicant_attestation_confirmation: z.string().trim().max(2000).optional(),
  interview_template: interviewTemplateSchema.optional(),
  evaluation_templates: evaluationTemplatesMapSchema.optional(),
});

export const recruitmentSettingsRecordSchema = recruitmentSettingsSchema.extend({
  id: z.literal(1),
  updated_at: timestampSchema,
});

export const publicRecruitmentConfigSchema = z.object({
  is_recruitment_open: z.boolean(),
  eligibility_rules: eligibilityRulesSchema,
  vmt_registration_url: z.string(),
  orientation_instructions: z.string(),
  survey_questions: publicSurveyQuestionBankSchema,
  categories: z.array(z.string()).optional(),
  role_overview_intro: z.string().optional(),
  role_responsibilities: z.record(z.string(), z.string()).optional(),
  privacy_waiver_notice: z.string().optional(),
  applicant_attestation: z.array(z.string()).optional(),
  applicant_attestation_confirmation: z.string().optional(),
});

export const recruitmentEndorsementReviewDetailsSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  nickname: z.string(),
  desired_role: z.enum(RECRUITMENT_ROLES),
  created_at: timestampSchema,
  avatar_object_key: z.string().nullable().optional(),
  endorsement_questions: z.array(dynamicFieldSchema).min(1),
  attestation_answers: z.record(z.string(), z.unknown()),
});

const applicantRecruitmentTimelineItemSchema = z.object({
  step_number: recruitmentStepNumberSchema,
  step_key: recruitmentStepKeySchema,
  attempt_number: z.number().int().positive(),
  status: recruitmentStageStatusSchema,
  transaction_type: z.enum([
    'scheduled',
    'rescheduled',
    'completed',
    'repeated_step',
    'returned_to_observation',
    'returned_to_interview',
    'skipped',
    'on_hold',
    'archived',
    'restored',
    'declined',
  ]),
  scheduled_at: z.string().nullable(),
  completed_at: z.string().nullable(),
  assigned_reviewer_name: z.string().nullable(),
  applicant_visible_notes: z.string().nullable(),
  created_at: timestampSchema,
});

export const applicantRecruitmentViewSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  first_name: z.string(),
  last_name: z.string(),
  full_name: z.string(),
  nickname: z.string(),
  avatar_object_key: z.string().nullable(),
  desired_role: z.enum(RECRUITMENT_ROLES),
  confirmed_role: z.enum(RECRUITMENT_ROLES).nullable(),
  current_step: recruitmentStepNumberSchema,
  status: recruitmentApplicationStatusSchema,
  dgroup_approval_status: z.string().nullable(),
  dgroup_leader_name: z.string(),
  vmt_registered: z.boolean(),
  service_commitments: commitmentsShapeSchema,
  assigned_rfid_member_id: z.string().nullable(),
  deployed_at: z.string().nullable(),
  transactions: z.array(applicantRecruitmentTimelineItemSchema),
});

export const recruitmentApplicationRecordSchema = z
  .object({
    id: z.string().uuid(),
    auth_user_id: z.string().uuid().nullable(),
    email: z.string().email(),
    first_name: z.string().min(1),
    middle_name: z.string().nullable(),
    last_name: z.string().min(1),
    full_name: z.string().min(1),
    nickname: z.string().min(1),
    phone: z.string().min(1),
    date_of_birth: dateSchema,
    gender: z.enum(['Male', 'Female']),
    life_stage: z.string().min(1),
    avatar_object_key: z.string().nullable(),
    access_token: z.string().optional(),
    desired_role: z.enum(RECRUITMENT_ROLES),
    confirmed_role: z.enum(RECRUITMENT_ROLES).nullable(),
    personal_details: z.object({
      wedding_anniversary: dateSchema.nullable().optional(),
      occupation: z.string().min(1),
      company_name: z.string().nullable().optional(),
    }),
    emergency_contact: z.object({
      name: z.string().min(1),
      phone: z.string().min(1),
      relation: z.string().min(1),
    }),
    application_history: z.object({
      is_first_time_applicant: z.boolean(),
      previous_application_notes: z.string().nullable().optional(),
    }),
    spiritual_background: z.object({
      ccf_member_since: monthYearSchema,
      other_ministries: z.string().nullable().optional(),
      glc1_status: z.enum(['Completed', 'Ongoing', 'None']),
      glc2_status: z.enum(['Completed', 'Ongoing', 'None']),
    }),
    dgroup_info: z.object({
      is_constant_attendee: z.boolean(),
      member_since: monthYearSchema,
      leader_name: z.string().min(1),
      leader_email: z.string().email(),
      leader_phone: z.string().min(1),
      is_dgroup_leader: z.boolean(),
      leader_since: monthYearSchema.nullable().optional(),
      dgroup_member_count: z.number().int().positive().nullable().optional(),
    }),
    applicant_attested_at: timestampSchema,
    survey_answers: z.record(z.string(), z.enum(['true', 'false'])),
    survey_score: z.number().int().min(0),
    survey_total: z.number().int().min(0),
    current_step: recruitmentStepNumberSchema,
    status: recruitmentApplicationStatusSchema,
    dgroup_approval_id: z.string().uuid().nullable(),
    dgroup_approval_status: z.string().nullable().optional(),
    vmt_registered: z.boolean(),
    ccf_vmt_id: z.string().nullable(),
    ccf_vmt_date: dateSchema.nullable(),
    vmt_registered_at: timestampSchema.nullable(),
    vmt_verified_by: z.string().uuid().nullable(),
    service_commitments: commitmentsShapeSchema,
    assigned_rfid_member_id: z.string().nullable(),
    application_type: recruitmentApplicationTypeSchema.optional(),
    reactivating_user_id: z.string().uuid().nullable().optional(),
    source_member_role: z.string().nullable().optional(),
    promoted_user_id: z.string().uuid().nullable(),
    deployed_at: timestampSchema.nullable(),
    created_at: timestampSchema,
    updated_at: timestampSchema,
  })
  .refine((application) => application.survey_total >= application.survey_score, {
    message: 'Survey total cannot be less than the score',
    path: ['survey_total'],
  });

export type RecruitmentSettingsInput = z.infer<typeof recruitmentSettingsSchema>;
