import { z } from 'zod';

export const formStatusSchema = z.enum(['draft', 'published', 'archived']);
export const formAudienceSchema = z.enum([
  'members',
  'signed_in_members',
  'public',
  'members_and_public',
]);
export const formMemberLookupModeSchema = z.enum(['both', 'rfid', 'name']);
export type FormMemberLookupMode = z.infer<typeof formMemberLookupModeSchema>;

export function resolveFormMemberLookupMode(
  metadata: Record<string, unknown> | null | undefined,
): FormMemberLookupMode {
  const parsed = formMemberLookupModeSchema.safeParse(metadata?.member_lookup_mode);
  return parsed.success ? parsed.data : 'both';
}

export const formDuplicatePolicySchema = z.enum([
  'block',
  'allow_update',
  'allow_multiple',
  'allow_multiple_update',
]);

export const formFieldApplicabilitySchema = z.enum(['all', 'member_only', 'public_only']);

export const adminFormInputSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1, 'Slug is required')
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
    title: z.string().trim().min(1, 'Title is required'),
    description: z.string().trim().nullable().optional(),
    status: formStatusSchema,
    duplicate_policy: formDuplicatePolicySchema,
    audience: formAudienceSchema,
    submission_opens_at: z.string().nullable().optional(),
    submission_closes_at: z.string().nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((data, ctx) => {
    const opensAt = data.submission_opens_at?.trim() ?? '';
    const closesAt = data.submission_closes_at?.trim() ?? '';
    if (opensAt && closesAt && closesAt <= opensAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Submission close must be after submission open',
        path: ['submission_closes_at'],
      });
    }
  });

export type AdminFormInput = z.infer<typeof adminFormInputSchema>;

export const formFieldOptionSchema = z.object({
  label: z.string().trim().min(1, 'Option label is required'),
  value: z.string().trim().min(1, 'Option value is required'),
});

export const formFieldInputSchema = z.object({
  field_key: z
    .string()
    .trim()
    .min(1, 'Field key is required')
    .regex(/^[a-z0-9_]+$/, 'Field key must be lowercase letters, numbers, and underscores'),
  label: z.string().trim().min(1, 'Label is required'),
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
    'date',
    'datetime',
    'boolean',
    'rating',
    'required_approval',
  ]),
  is_required: z.boolean().default(false),
  is_active: z.boolean().default(true),
  placeholder: z.string().trim().nullable().optional(),
  help_text: z.string().trim().nullable().optional(),
  options: z.array(formFieldOptionSchema).default([]),
  validation_rules: z.record(z.string(), z.unknown()).default({}),
  field_applicability: formFieldApplicabilitySchema.default('all'),
  display_order: z.number().int().min(0).default(0),
});

export type FormFieldInput = z.infer<typeof formFieldInputSchema>;

// Form values type used in react-hook-form (options as object array with id for useFieldArray)
export const formFieldFormOptionSchema = z.object({
  label: z.string().trim().min(1, 'Option label is required'),
  value: z.string().trim().min(1, 'Option value is required'),
});

export const formFieldFormSchema = z
  .object({
    field_key: z
      .string()
      .trim()
      .min(1, 'Field key is required')
      .regex(/^[a-z0-9_]+$/, 'Field key must be lowercase letters, numbers, and underscores'),
    label: z.string().trim().min(1, 'Label is required'),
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
      'date',
      'datetime',
      'boolean',
      'rating',
      'required_approval',
    ]),
    is_required: z.boolean().catch(false),
    is_active: z.boolean().catch(true),
    placeholder: z.string().trim().nullable().optional().catch(''),
    help_text: z.string().trim().nullable().optional().catch(''),
    options: z.array(formFieldFormOptionSchema).catch([]),
    field_applicability: formFieldApplicabilitySchema.catch('all'),
    val_min_length: z.string().optional().catch(''),
    val_max_length: z.string().optional().catch(''),
    val_pattern: z.string().optional().catch(''),
    val_min: z.string().optional().catch(''),
    val_max: z.string().optional().catch(''),
    val_min_selections: z.string().optional().catch(''),
    val_max_selections: z.string().optional().catch(''),
    val_min_date: z.string().optional().catch(''),
    val_max_date: z.string().optional().catch(''),
    val_approver_type: z.enum(['user', 'role']).optional().catch('user'),
    val_approver_email: z.string().optional().catch(''),
    val_approver_name: z.string().optional().catch(''),
    val_approver_user_id: z.string().optional().catch(''),
    val_approver_role: z.string().optional().catch(''),
    val_approver_role_label: z.string().optional().catch(''),
  })
  .superRefine((values, context) => {
    if (values.field_type === 'required_approval') {
      const approverType = values.val_approver_type === 'role' ? 'role' : 'user';
      if (approverType === 'role') {
        if (!values.val_approver_role || values.val_approver_role.trim() === '') {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please select an approver role.',
            path: ['val_approver_role'],
          });
        }
      } else if (!values.val_approver_email || values.val_approver_email.trim() === '') {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please select an approver.',
          path: ['val_approver_email'],
        });
      }
    }

    if (values.field_type === 'rating' && values.val_max && values.val_max.trim() !== '') {
      const parsedMax = Number(values.val_max.trim());
      if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 10) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Rating scale must be a whole number between 1 and 10.',
          path: ['val_max'],
        });
      }
    }
  });

export type FormFieldFormValues = z.infer<typeof formFieldFormSchema>;

export const DEFAULT_FORM_FIELD_VALUES: FormFieldFormValues = {
  field_key: '',
  label: '',
  field_type: 'text',
  is_required: false,
  is_active: true,
  placeholder: '',
  help_text: '',
  options: [],
  field_applicability: 'all',
  val_min_length: '',
  val_max_length: '',
  val_pattern: '',
  val_min: '',
  val_max: '',
  val_min_selections: '',
  val_max_selections: '',
  val_min_date: '',
  val_max_date: '',
  val_approver_type: 'user',
  val_approver_email: '',
  val_approver_name: '',
  val_approver_user_id: '',
  val_approver_role: '',
  val_approver_role_label: '',
};
