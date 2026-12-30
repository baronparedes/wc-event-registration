import { z } from 'zod';

import { RECRUITMENT_ROLES } from '../constants';
import {
  ccfMemberSinceSchema,
  commitmentsShapeSchema,
  dateSchema,
  dgroupMemberSinceSchema,
  dobSchema,
  emergencyPhoneSchema,
  leaderPhoneSchema,
  monthYearSchema,
  optionalDateSchema,
  phoneSchema,
} from './primitives';

export const recruitmentStep1Schema = z
  .object({
    email: z
      .string({ message: 'Email address is required' })
      .trim()
      .min(1, 'Email address is required')
      .email('Invalid email address')
      .toLowerCase(),
    first_name: z
      .string({ message: 'First name is required' })
      .trim()
      .min(1, 'First name is required')
      .max(100, 'First name must be at most 100 characters'),
    middle_name: z
      .string()
      .trim()
      .max(100, 'Middle name must be at most 100 characters')
      .optional()
      .nullable(),
    last_name: z
      .string({ message: 'Last name is required' })
      .trim()
      .min(1, 'Last name is required')
      .max(100, 'Last name must be at most 100 characters'),
    nickname: z
      .string({ message: 'Nickname is required' })
      .trim()
      .min(1, 'Nickname is required')
      .max(100, 'Nickname must be at most 100 characters'),
    phone: phoneSchema,
    date_of_birth: dobSchema,
    gender: z.enum(['Male', 'Female'], { message: 'Please select a gender' }),
    life_stage: z
      .string({ message: 'Please select a life stage' })
      .trim()
      .min(1, 'Please select a life stage')
      .max(100),
    avatar_image_base64: z.string().max(1_500_000).optional().nullable(),
    desired_role: z.enum(RECRUITMENT_ROLES, { message: 'Please select a desired role' }),
    personal_details: z.object({
      wedding_anniversary: dateSchema.optional().nullable(),
      occupation: z
        .string({ message: 'Occupation is required' })
        .trim()
        .min(1, 'Occupation is required')
        .max(150, 'Occupation must be at most 150 characters'),
      company_name: z
        .string()
        .trim()
        .max(150, 'Company name must be at most 150 characters')
        .optional()
        .nullable(),
    }),
    emergency_contact: z.object({
      name: z
        .string({ message: 'Emergency contact name is required' })
        .trim()
        .min(1, 'Emergency contact name is required')
        .max(150),
      phone: emergencyPhoneSchema,
      relation: z
        .string({ message: 'Relation to the applicant is required' })
        .trim()
        .min(1, 'Relation to the applicant is required')
        .max(100),
    }),
    application_history: z.object({
      is_first_time_applicant: z.boolean(),
      previous_application_notes: z.string().trim().max(2000).optional().nullable(),
    }),
    spiritual_background: z.object({
      ccf_member_since: ccfMemberSinceSchema,
      other_ministries: z.string().trim().max(1000).optional().nullable(),
      glc1_status: z.enum(['Completed', 'Ongoing', 'None'], {
        message: 'Please select your GLC 1 status',
      }),
      glc2_status: z
        .enum(['Completed', 'Ongoing', 'None'], {
          message: 'Please select your GLC 2 status',
        })
        .optional(),
    }),
    dgroup_info: z.object({
      is_constant_attendee: z.boolean({
        message: 'Please indicate if you are a constant DGroup attendee',
      }),
      member_since: dgroupMemberSinceSchema,
      leader_name: z
        .string({ message: 'DGroup leader name is required' })
        .trim()
        .min(1, 'DGroup leader name is required')
        .max(150),
      leader_email: z
        .string({ message: 'DGroup leader email is required' })
        .trim()
        .min(1, 'DGroup leader email is required')
        .email('Invalid email address')
        .toLowerCase(),
      leader_phone: leaderPhoneSchema,
      is_dgroup_leader: z.boolean(),
      leader_since: monthYearSchema.optional().nullable(),
      dgroup_member_count: z
        .number()
        .int()
        .positive('Member count must be positive')
        .optional()
        .nullable(),
    }),
    survey_answers: z.record(z.string(), z.enum(['true', 'false'])),
    applicant_attested: z.literal(true),
    reactivating_user_id: z.string().uuid().optional().nullable(),
    upgrading_user_id: z.string().uuid().optional().nullable(),
  })
  .superRefine((application, context) => {
    if (
      !application.application_history.is_first_time_applicant &&
      !application.application_history.previous_application_notes?.trim()
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Previous application details are required for returning applicants',
        path: ['application_history', 'previous_application_notes'],
      });
    }

    if (application.life_stage === 'Married' && !application.personal_details.wedding_anniversary) {
      context.addIssue({
        code: 'custom',
        message: 'Wedding anniversary is required for married applicants',
        path: ['personal_details', 'wedding_anniversary'],
      });
    }

    if (application.dgroup_info.is_dgroup_leader && !application.dgroup_info.leader_since) {
      context.addIssue({
        code: 'custom',
        message: 'DGroup Leader Since is required when the applicant is a DGroup leader.',
        path: ['dgroup_info', 'leader_since'],
      });
    }

    if (
      application.spiritual_background.glc1_status === 'Completed' &&
      !application.spiritual_background.glc2_status
    ) {
      context.addIssue({
        code: 'custom',
        message: 'GLC 2 Course Status is required when GLC 1 is completed.',
        path: ['spiritual_background', 'glc2_status'],
      });
    }
  });

export const dgroupEndorsementDecisionSchema = z.object({
  action: z.literal('submit_decision'),
  token: z.string().trim().min(1),
  decision: z.enum(['approved', 'rejected']),
  notes: z.string().trim().max(1000).optional().nullable(),
  attestation_answers: z.record(z.string(), z.unknown()).optional(),
});

export const applicantCommitmentsSchema = z
  .object(commitmentsShapeSchema.shape)
  .refine((commitments) => Object.values(commitments).some((slots) => (slots?.length ?? 0) > 0), {
    message: 'Select at least one Sunday service slot',
    path: ['root'],
  });

export const editApplicantProfileSchema = z.object({
  first_name: z.string().trim().min(1, 'First name is required').max(100),
  middle_name: z.string().trim().max(100).or(z.literal('')).optional().nullable(),
  last_name: z.string().trim().min(1, 'Last name is required').max(100),
  nickname: z.string().trim().min(1, 'Nickname is required').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: phoneSchema,
  date_of_birth: dateSchema,
  gender: z.enum(['Male', 'Female']),
  life_stage: z.string().trim().min(1, 'Life stage is required').max(100),
  occupation: z.string().trim().min(1, 'Occupation is required').max(150),
  company_name: z.string().trim().max(150).or(z.literal('')).optional().nullable(),
  wedding_anniversary: optionalDateSchema,
  emergency_name: z.string().trim().min(1, 'Emergency contact name is required').max(150),
  emergency_phone: emergencyPhoneSchema,
  emergency_relation: z.string().trim().min(1, 'Emergency relation is required').max(100),
});

export type RecruitmentStep1Input = z.infer<typeof recruitmentStep1Schema>;
export type DgroupEndorsementDecisionInput = z.infer<typeof dgroupEndorsementDecisionSchema>;
export type ApplicantCommitmentsInput = z.infer<typeof applicantCommitmentsSchema>;
export type EditApplicantProfileInput = z.infer<typeof editApplicantProfileSchema>;
