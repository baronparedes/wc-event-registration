import { z } from 'zod';

import { VALIDATION_PATTERNS } from '@/config/constants';

import { RECRUITMENT_SERVICE_SLOTS } from '../constants';

export const monthYearPattern = /^\d{4} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;
export const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export const timestampSchema = z.string().datetime({ offset: true });

export const createDateSchema = (label = 'Date') =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .regex(datePattern, `${label} must be in YYYY-MM-DD format`)
    .refine((value) => {
      const [year, month, day] = value.split('-').map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      );
    }, `${label} is invalid`);

export const dateSchema = createDateSchema('Date');
export const dobSchema = createDateSchema('Date of birth');

export const optionalDateSchema = z
  .string()
  .trim()
  .regex(datePattern, 'Date must be in YYYY-MM-DD format')
  .or(z.literal(''))
  .optional()
  .nullable();

export const createMonthYearSchema = (label = 'Month and year') =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .regex(monthYearPattern, `${label} must use YYYY MMM format`);

export const monthYearSchema = createMonthYearSchema('Month and year');
export const ccfMemberSinceSchema = createMonthYearSchema('CCF Member Since date');
export const dgroupMemberSinceSchema = createMonthYearSchema('DGroup Member Since date');

export const createPhoneSchema = (label = 'Mobile number') =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .min(5, `${label} is too short`)
    .max(30, `${label} is too long`)
    .regex(VALIDATION_PATTERNS.phone, 'Invalid Philippine mobile number');

export const phoneSchema = createPhoneSchema('Mobile number');
export const emergencyPhoneSchema = createPhoneSchema('Emergency contact number');
export const leaderPhoneSchema = createPhoneSchema('DGroup leader mobile number');

export const dynamicFieldOptionSchema = z.object({
  label: z.string(),
  value: z.string(),
  toggle_label: z.string().optional(),
  toggle_default: z.boolean().optional(),
});

export const dynamicFieldSchema = z.object({
  id: z.string().optional(),
  field_key: z.string().trim().min(1),
  label: z.string(),
  field_type: z.enum([
    'text',
    'textarea',
    'number',
    'email',
    'phone',
    'select',
    'radio',
    'checkbox',
    'multi_select',
    'multi_select_toggle',
    'date',
    'datetime',
    'boolean',
    'color_picker',
    'rating',
    'required_approval',
  ]),
  is_required: z.boolean(),
  is_active: z.boolean().optional(),
  placeholder: z.string().nullable().optional(),
  help_text: z.string().nullable().optional(),
  options: z.array(dynamicFieldOptionSchema).optional(),
  validation_rules: z.record(z.string(), z.unknown()).optional(),
  display_order: z.number().int().optional(),
});

export const surveyQuestionSchema = dynamicFieldSchema.extend({
  correct_answer: z.enum(['true', 'false']),
  explanation: z.string().optional(),
});

function hasActiveQuestion(questions: Array<{ is_active?: boolean }>): boolean {
  return questions.some((question) => question.is_active === true);
}

export const surveyQuestionBankSchema = z
  .array(surveyQuestionSchema)
  .min(1)
  .refine(hasActiveQuestion, 'At least one survey question must be active');

export const endorsementQuestionBankSchema = z
  .array(dynamicFieldSchema)
  .min(1)
  .refine(hasActiveQuestion, 'At least one endorsement question must be active');

export const publicSurveyQuestionBankSchema = z
  .array(dynamicFieldSchema)
  .min(1)
  .refine(hasActiveQuestion, 'At least one survey question must be active');

export const eligibilityRulesSchema = z
  .object({
    min_age: z.number().int().min(0),
    max_age: z.number().int().min(0),
    requires_glc1_completed: z.boolean(),
    min_dgroup_months: z.number().int().min(0),
  })
  .refine((rules) => rules.max_age >= rules.min_age, {
    message: 'Maximum age must be greater than or equal to minimum age',
    path: ['max_age'],
  });

export const reactivationRulesSchema = z
  .object({
    orientation_sundays_threshold: z.number().int().min(1),
    full_recruitment_sundays_threshold: z.number().int().min(1),
  })
  .refine(
    (rules) => rules.full_recruitment_sundays_threshold >= rules.orientation_sundays_threshold,
    {
      message:
        'Full recruitment threshold must be greater than or equal to the orientation threshold',
      path: ['full_recruitment_sundays_threshold'],
    },
  );

export const recruitmentApplicationTypeSchema = z.enum([
  'new',
  'reactivation_orientation',
  'reactivation_full',
  'role_upgrade',
]);

export const commitmentsShapeSchema = z.object({
  first_sunday: z.array(z.enum(RECRUITMENT_SERVICE_SLOTS)).optional(),
  second_sunday: z.array(z.enum(RECRUITMENT_SERVICE_SLOTS)).optional(),
  third_sunday: z.array(z.enum(RECRUITMENT_SERVICE_SLOTS)).optional(),
  fourth_sunday: z.array(z.enum(RECRUITMENT_SERVICE_SLOTS)).optional(),
  fifth_sunday: z.array(z.enum(RECRUITMENT_SERVICE_SLOTS)).optional(),
});

export const recruitmentStepKeySchema = z.enum([
  'register',
  'interview',
  'orientation',
  'observation',
  'evaluation',
  'onboarding',
  'vmt_registration',
  'rfid_releasing',
  'deployment',
]);

export const recruitmentStepNumberSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
  z.literal(9),
]);

export const recruitmentApplicationStatusSchema = z.enum([
  'active',
  'archived',
  'on_hold',
  'deployed',
  'declined',
  'withdrawn',
]);

export const recruitmentStageStatusSchema = z.enum([
  'locked',
  'pending',
  'scheduled',
  'in_progress',
  'completed',
  'skipped',
  'on_hold',
  'archived',
  'declined',
]);
