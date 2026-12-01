import { z } from 'zod';

import { RECRUITMENT_ROLES } from '../constants';
import { applicantCommitmentsSchema } from './applicationSchemas';
import {
  dateSchema,
  emergencyPhoneSchema,
  phoneSchema,
  recruitmentStageStatusSchema,
  recruitmentStepKeySchema,
  recruitmentStepNumberSchema,
  timestampSchema,
} from './primitives';

export const adminUpdateStageSchema = z
  .object({
    action: z.enum([
      'complete_vmt',
      'save_commitments',
      'resend_endorsement',
      'request_endorsement',
      'update_stage',
      'repeat_step',
      'return_to_observation',
      'return_to_interview',
      'archive_applicant',
      'restore_applicant',
      'add_note',
      'upload_avatar',
      'cancel_schedule',
      'update_profile',
    ]),
    application_id: z.string().uuid(),
    token: z.string().trim().min(1).optional(),
    step_number: z.number().int().min(1).max(9).optional(),
    status: z
      .enum([
        'pending',
        'scheduled',
        'in_progress',
        'completed',
        'skipped',
        'declined',
        'on_hold',
        'archived',
      ])
      .optional(),
    scheduled_at: z.string().datetime({ offset: true }).optional().nullable(),
    assigned_reviewer_id: z.string().uuid().optional().nullable(),
    assigned_reviewer_name: z.string().trim().max(150).optional().nullable(),
    rubric_data: z.record(z.string(), z.unknown()).optional(),
    notes: z.string().trim().max(5000).optional().nullable(),
    applicant_visible_notes: z.string().trim().max(2000).optional().nullable(),
    confirmed_role: z.enum(RECRUITMENT_ROLES).optional(),
    ccf_vmt_id: z.string().trim().max(100).optional().nullable(),
    ccf_vmt_date: dateSchema.optional().nullable(),
    assigned_rfid_member_id: z.string().trim().max(100).optional().nullable(),
    service_commitments: applicantCommitmentsSchema.optional(),
    override_endorsement_gate: z.boolean().optional().default(false),
    image_base64: z.string().max(1_500_000).optional().nullable(),
    leader_name: z.string().trim().max(150).optional().nullable(),
    leader_email: z.string().trim().email().optional().nullable(),
    leader_contact_number: z.string().trim().max(50).optional().nullable(),
    profile: z
      .object({
        first_name: z.string().trim().min(1, 'First name is required').max(100),
        middle_name: z.string().trim().max(100).optional().nullable(),
        last_name: z.string().trim().min(1, 'Last name is required').max(100),
        nickname: z.string().trim().min(1, 'Nickname is required').max(100),
        email: z.string().trim().email('Valid email is required').toLowerCase(),
        phone: phoneSchema,
        date_of_birth: dateSchema.optional(),
        gender: z.enum(['Male', 'Female']).optional(),
        life_stage: z.string().trim().min(1).max(100).optional(),
        personal_details: z
          .object({
            occupation: z.string().trim().min(1).max(150).optional(),
            company_name: z.string().trim().max(150).optional().nullable(),
            wedding_anniversary: dateSchema.optional().nullable(),
          })
          .optional(),
        emergency_contact: z
          .object({
            name: z.string().trim().min(1).max(150).optional(),
            phone: emergencyPhoneSchema.optional(),
            relation: z.string().trim().min(1).max(100).optional(),
          })
          .optional(),
      })
      .optional(),
  })
  .superRefine((request, context) => {
    if (request.action === 'update_stage' && (!request.step_number || !request.status)) {
      context.addIssue({
        code: 'custom',
        message: 'step_number and status are required for update_stage',
        path: ['step_number'],
      });
    }
    if (
      request.action === 'repeat_step' &&
      request.step_number !== 2 &&
      request.step_number !== 4 &&
      request.step_number !== 5
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Only interview, observation, and evaluation can be repeated',
        path: ['step_number'],
      });
    }
    if (request.action === 'return_to_interview' && request.step_number !== 3) {
      context.addIssue({
        code: 'custom',
        message: 'return_to_interview must reference orientation step 3',
        path: ['step_number'],
      });
    }
    if (request.action === 'return_to_observation' && request.step_number !== 5) {
      context.addIssue({
        code: 'custom',
        message: 'return_to_observation must reference evaluation step 5',
        path: ['step_number'],
      });
    }
    if (request.action === 'add_note' && (!request.step_number || !request.notes?.trim())) {
      context.addIssue({
        code: 'custom',
        message: 'step_number and notes are required for add_note',
        path: ['notes'],
      });
    }
    if (request.action === 'upload_avatar' && !request.image_base64) {
      context.addIssue({
        code: 'custom',
        message: 'image_base64 is required for upload_avatar',
        path: ['image_base64'],
      });
    }
  });

export const addRecruiterNoteSchema = z.object({
  application_id: z.string().uuid(),
  step_number: z.number().int().min(1).max(9),
  content: z.string().trim().min(1, 'Note content cannot be empty').max(5000),
});

export const recruitmentPipelineTransactionSchema = z.object({
  id: z.string().uuid(),
  application_id: z.string().uuid(),
  step_number: recruitmentStepNumberSchema,
  step_key: recruitmentStepKeySchema,
  attempt_number: z.number().int().positive(),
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
  from_step: recruitmentStepNumberSchema.nullable(),
  to_step: recruitmentStepNumberSchema.nullable(),
  status: recruitmentStageStatusSchema,
  assigned_reviewer_id: z.string().uuid().nullable(),
  assigned_reviewer_name: z.string().nullable(),
  scheduled_at: timestampSchema.nullable(),
  completed_at: timestampSchema.nullable(),
  rubric_data: z.record(z.string(), z.unknown()),
  notes: z.string().nullable(),
  applicant_visible_notes: z.string().nullable(),
  created_by_user_id: z.string().uuid().nullable(),
  created_at: timestampSchema,
});

export type AddRecruiterNotePayload = z.infer<typeof addRecruiterNoteSchema>;
export type AdminUpdateStageInput = z.input<typeof adminUpdateStageSchema>;
