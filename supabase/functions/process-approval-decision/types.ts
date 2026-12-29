import type { Database } from '../_shared/database.types.ts';
import { z } from '../_shared/validation.ts';

export const endorsementQuestionSchema = z.object({
  id: z.string().optional(),
  field_key: z.string().min(1),
  label: z.string(),
  field_type: z.string(),
  is_required: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  options: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .optional()
    .default([]),
  validation_rules: z.record(z.string(), z.unknown()).optional(),
});

export type EndorsementQuestion = z.infer<typeof endorsementQuestionSchema>;

export const processApprovalDecisionSchema = z
  .object({
    action: z.enum(['get_review_data', 'submit_decision', 'delegate_approval']),
    token: z.string().trim().optional(),
    approval_id: z.string().uuid().optional(),
    application_id: z.string().uuid().optional(),
    decision: z.enum(['approved', 'rejected']).optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
    reviewer_email: z.string().trim().email().optional().nullable(),
    assigned_to_email: z.string().trim().email().optional().nullable(),
    assigned_to_user_id: z.string().uuid().optional().nullable(),
    attestation_answers: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((data) => Boolean(data.token || data.approval_id || data.application_id), {
    message: 'Either token, approval_id, or application_id must be provided',
    path: ['token'],
  })
  .refine((data) => !data.application_id || data.action === 'submit_decision', {
    message: 'application_id is only supported when submitting an endorsement override decision',
    path: ['application_id'],
  })
  .refine((data) => data.action !== 'submit_decision' || Boolean(data.decision), {
    message: 'Decision (approved or rejected) is required when submitting a decision',
    path: ['decision'],
  })
  .refine((data) => data.action !== 'delegate_approval' || Boolean(data.assigned_to_email), {
    message: 'assigned_to_email is required when delegating approval',
    path: ['assigned_to_email'],
  })
  .refine((data) => !data.attestation_answers || data.action === 'submit_decision', {
    message: 'attestation_answers can only be submitted with a decision',
    path: ['attestation_answers'],
  });

export type ProcessApprovalDecisionRequest = z.infer<typeof processApprovalDecisionSchema>;

export type ApprovalRequestRow = Database['public']['Tables']['approval_requests']['Row'];

export type DelegateRpcData = {
  success?: boolean;
  approval_id?: string;
  assigned_to_email?: string;
  assigned_to_user_id?: string | null;
  title?: string;
  access_token?: string;
  requester_name?: string;
  requester_email?: string | null;
  summary?: string | null;
  entity_type?: string;
  error?: string;
};

export function jsonResponse(
  corsHeaders: Record<string, string>,
  status: number,
  body: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function extractAvatarObjectKey(metadata: unknown): string | null {
  const record = asRecord(metadata);
  if (!record || typeof record.avatar_object_key !== 'string') {
    return null;
  }
  return record.avatar_object_key;
}
