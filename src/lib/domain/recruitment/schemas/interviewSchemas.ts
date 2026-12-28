import { z } from 'zod';

export const interviewProfileRefKeySchema = z.enum([
  'glc1_status',
  'other_ministries',
  'dgroup_member',
  'dgroup_consistent',
  'life_stage',
  'occupation',
  'ccf_member_since',
]);

export const interviewChecklistItemSchema = z.object({
  item_key: z.string().trim().min(1, 'Item key is required').max(100),
  label: z.string().trim().min(1, 'Label is required').max(500),
  group_label: z.string().trim().max(300).nullable().optional(),
  help_text: z.string().trim().max(1000).nullable().optional(),
  profile_ref_key: interviewProfileRefKeySchema.nullable().optional(),
  is_active: z.boolean(),
  display_order: z.number().int().min(0),
});

export const interviewQuestionItemSchema = z.object({
  question_key: z.string().trim().min(1, 'Question key is required').max(100),
  prompt: z.string().trim().min(1, 'Prompt is required').max(1000),
  help_text: z.string().trim().max(1000).nullable().optional(),
  profile_ref_key: interviewProfileRefKeySchema.nullable().optional(),
  roles_only: z.array(z.string().trim().min(1).max(80)).nullable().optional(),
  methods_options: z.array(z.string().trim().min(1).max(120)).nullable().optional(),
  is_active: z.boolean(),
  display_order: z.number().int().min(0),
});

export const interviewTemplateSchema = z.object({
  guidance_notes: z
    .array(z.string().trim().min(1, 'Guidance note cannot be empty').max(1000))
    .max(15),
  checklist_items: z
    .array(interviewChecklistItemSchema)
    .min(1, 'At least one checklist item is required')
    .refine((items) => items.some((item) => item.is_active), {
      message: 'At least one interview checklist item must be active',
    }),
  interview_questions: z
    .array(interviewQuestionItemSchema)
    .min(1, 'At least one interview question is required')
    .refine((questions) => questions.some((q) => q.is_active), {
      message: 'At least one interview question must be active',
    }),
  ending_note: z.string().trim().max(2000),
});

export const interviewChecklistResponseSchema = z.object({
  answer: z.enum(['yes', 'no']).nullable().optional().default(null),
  remarks: z.string().max(2000).optional().default(''),
});

export const interviewQuestionResponseSchema = z.object({
  notes: z.string().max(4000).optional().default(''),
  selected_methods: z.array(z.string()).optional(),
});

export const interviewRecommendationSchema = z.enum([
  'recommended',
  'needs_follow_up',
  'not_recommended',
]);

export const recruitmentInterviewSheetSchema = z.object({
  id: z.string().uuid(),
  application_id: z.string().uuid(),
  attempt_number: z.number().int().min(1),
  status: z.enum(['draft', 'submitted']),
  interviewer_user_id: z.string().uuid().nullable(),
  interviewer_name: z.string(),
  interview_date: z.string().nullable(),
  checklist_responses: z.record(z.string(), interviewChecklistResponseSchema).default({}),
  question_responses: z.record(z.string(), interviewQuestionResponseSchema).default({}),
  show_role_specific_sections: z.boolean().default(false),
  recommendation: interviewRecommendationSchema.nullable(),
  overall_remarks: z.string().nullable(),
  template_snapshot: interviewTemplateSchema.nullable().optional(),
  submitted_at: z.string().nullable(),
  submitted_by: z.string().uuid().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  updated_by: z.string().uuid().nullable(),
});
