import { z } from 'zod';

export const evaluationMetadataFieldSchema = z.object({
  field_key: z.string().trim().min(1, 'Field key is required').max(100),
  label: z.string().trim().min(1, 'Label is required').max(200),
  field_type: z.enum(['text', 'number', 'textarea', 'multi_select', 'checkbox']),
  placeholder: z.string().trim().max(200).nullable().optional(),
  options: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  default_values: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  is_required: z.boolean(),
  is_active: z.boolean(),
  display_order: z.number().int().min(0),
});

export const evaluationRatingScaleItemSchema = z.object({
  value: z.number().int().min(1).max(4),
  label: z.string().trim().min(1, 'Scale label is required').max(100),
  description: z.string().trim().min(1, 'Scale description is required').max(500),
});

export const evaluationRecommendationSchema = z.enum([
  'passed',
  're_evaluate',
  're_train',
  'trial_assignment',
  'fail',
]);

export const evaluationRecommendationBandSchema = z.object({
  code: evaluationRecommendationSchema,
  short_code: z.string().trim().min(1).max(10),
  label: z.string().trim().min(1).max(100),
  min_score: z.number().min(0).max(4),
  max_score: z.number().min(0).max(4),
});

export const evaluationCriterionItemSchema = z.object({
  item_key: z.string().trim().min(1, 'Item key is required').max(100),
  label: z.string().trim().min(1, 'Criterion label is required').max(500),
  help_text: z.string().trim().max(1000).nullable().optional(),
  is_active: z.boolean(),
  display_order: z.number().int().min(0),
});

export const evaluationSectionVisibilitySchema = z.object({
  field_key: z.string().trim().min(1).max(100),
  includes_any: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
});

export const evaluationSectionSchema = z.object({
  section_key: z.string().trim().min(1, 'Section key is required').max(100),
  roman_numeral: z.string().trim().min(1, 'Roman numeral is required').max(16),
  title: z.string().trim().min(1, 'Section title is required').max(200),
  allow_na: z.boolean(),
  is_active: z.boolean(),
  display_order: z.number().int().min(0),
  visible_when_metadata: evaluationSectionVisibilitySchema.nullable().optional(),
  items: z.array(evaluationCriterionItemSchema).min(1, 'At least one criterion item is required'),
});

export const evaluationTemplateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  guidance_notes: z
    .array(z.string().trim().min(1, 'Guidance note cannot be empty').max(1000))
    .max(15),
  metadata_fields: z.array(evaluationMetadataFieldSchema).max(20),
  rating_scale: z.array(evaluationRatingScaleItemSchema).min(1).max(10),
  recommendation_bands: z.array(evaluationRecommendationBandSchema).min(1).max(10),
  sections: z
    .array(evaluationSectionSchema)
    .min(1, 'At least one section is required')
    .refine(
      (sections) =>
        sections.some(
          (section) => section.is_active && section.items.some((item) => item.is_active),
        ),
      {
        message: 'At least one active evaluation criterion is required',
      },
    ),
});

export const evaluationTemplatesMapSchema = z.record(
  z.string().trim().min(1).max(80),
  evaluationTemplateSchema,
);

export const evaluationCriterionRatingValueSchema = z
  .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal('NA')])
  .nullable();

export const evaluationMetadataValueSchema = z
  .union([z.string().max(1000), z.number(), z.boolean(), z.array(z.string().max(200)).max(20)])
  .nullable();

export const recruitmentEvaluationSheetSchema = z.object({
  id: z.string().uuid(),
  application_id: z.string().uuid(),
  attempt_number: z.number().int().min(1),
  role: z.string().min(1),
  status: z.enum(['draft', 'submitted']),
  evaluator_user_id: z.string().uuid().nullable(),
  evaluator_name: z.string(),
  evaluation_date: z.string().nullable(),
  metadata_responses: z.record(z.string(), evaluationMetadataValueSchema).default({}).catch({}),
  criterion_ratings: z
    .record(z.string(), evaluationCriterionRatingValueSchema)
    .default({})
    .catch({}),
  total_score: z.coerce.number().nullable().optional().default(null),
  rated_items_count: z.coerce.number().int().min(0).default(0),
  computed_rating: z.coerce.number().nullable().optional().default(null),
  computed_recommendation: evaluationRecommendationSchema.nullable().optional().default(null),
  recommendation: evaluationRecommendationSchema.nullable(),
  comments: z.string().nullable(),
  template_snapshot: evaluationTemplateSchema.nullable().optional(),
  submitted_at: z.string().nullable(),
  submitted_by: z.string().uuid().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  updated_by: z.string().uuid().nullable(),
});
