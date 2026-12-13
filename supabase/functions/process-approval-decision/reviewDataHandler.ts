import type { SupabaseClient } from '../_shared/handler.ts';
import { loadActiveEndorsementQuestions } from './endorsementHelpers.ts';
import {
  type ApprovalRequestRow,
  asRecord,
  extractAvatarObjectKey,
  jsonResponse,
} from './types.ts';

async function fetchFormSubmissionDetails(
  supabase: SupabaseClient,
  entityId: string,
): Promise<Record<string, unknown> | null> {
  const { data: submission } = await supabase
    .from('form_submissions')
    .select(
      `
      id,
      status,
      source,
      submitted_at,
      public_registrant_info,
      forms:form_id (
        id,
        title,
        slug,
        description
      ),
      form_submission_answers (
        id,
        answer_text,
        form_fields:form_field_id (
          id,
          label,
          field_key,
          field_type,
          display_order
        )
      )
    `,
    )
    .eq('id', entityId)
    .maybeSingle();

  return submission ?? null;
}

async function fetchServiceExcuseDetails(
  supabase: SupabaseClient,
  entityId: string,
): Promise<Record<string, unknown> | null> {
  const { data: excuse } = await supabase
    .from('service_excuse_requests')
    .select(
      `
      id,
      user_id,
      member_id,
      request_date,
      start_date,
      end_date,
      services,
      reason,
      status,
      is_long_leave,
      created_at,
      users:user_id (
        id,
        member_id,
        full_name,
        nickname,
        email,
        phone
      )
    `,
    )
    .eq('id', entityId)
    .maybeSingle();

  return excuse ?? null;
}

async function fetchRecruitmentEndorsementDetails(
  supabase: SupabaseClient,
  approval: ApprovalRequestRow,
  corsHeaders: Record<string, string>,
): Promise<
  { ok: true; details: Record<string, unknown> | null } | { ok: false; response: Response }
> {
  const { data: application, error: applicationError } = await supabase
    .from('recruitment_applications')
    .select(
      'id, first_name, middle_name, last_name, full_name, nickname, desired_role, created_at, avatar_object_key',
    )
    .eq('id', approval.entity_id)
    .eq('dgroup_approval_id', approval.id)
    .maybeSingle();

  if (applicationError) {
    console.error('Error fetching recruitment endorsement application:', applicationError);
    return {
      ok: false,
      response: jsonResponse(corsHeaders, 500, {
        success: false,
        error: 'Database error fetching recruitment endorsement',
        error_code: 'DB_ERROR',
      }),
    };
  }

  const questionsResult = await loadActiveEndorsementQuestions(supabase, corsHeaders);
  if (!questionsResult.ok) {
    return questionsResult;
  }

  const metadataRecord = asRecord(approval.metadata);
  const metadataAvatarKey = extractAvatarObjectKey(approval.metadata);
  const resolvedAvatarObjectKey = application?.avatar_object_key || metadataAvatarKey;

  const details = application
    ? {
        ...application,
        avatar_object_key: resolvedAvatarObjectKey,
        endorsement_questions: questionsResult.questions,
        attestation_answers: metadataRecord?.attestation_answers ?? {},
      }
    : null;

  return { ok: true, details };
}

export async function handleGetReviewData(
  supabase: SupabaseClient,
  approval: ApprovalRequestRow,
  isExpired: boolean,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  let entityDetails: Record<string, unknown> | null = null;

  if (approval.entity_type === 'form_submission') {
    entityDetails = await fetchFormSubmissionDetails(supabase, approval.entity_id);
  } else if (approval.entity_type === 'service_excuse') {
    entityDetails = await fetchServiceExcuseDetails(supabase, approval.entity_id);
  } else if (String(approval.entity_type) === 'recruitment_endorsement') {
    const endorsementResult = await fetchRecruitmentEndorsementDetails(
      supabase,
      approval,
      corsHeaders,
    );
    if (!endorsementResult.ok) {
      return endorsementResult.response;
    }
    entityDetails = endorsementResult.details;
  }

  return jsonResponse(corsHeaders, 200, {
    success: true,
    approval: {
      id: approval.id,
      entity_type: approval.entity_type,
      entity_id: approval.entity_id,
      status: approval.status,
      title: approval.title,
      summary: approval.summary,
      requester_name: approval.requester_name,
      requester_email: approval.requester_email,
      requester_avatar_object_key: extractAvatarObjectKey(approval.metadata),
      assigned_to_email: approval.assigned_to_email,
      assigned_to_role: approval.assigned_to_role ?? null,
      decided_at: approval.decided_at,
      decided_by_email: approval.decided_by_email,
      decision_notes: approval.decision_notes,
      token_expires_at: approval.token_expires_at,
      is_expired: isExpired,
      created_at: approval.created_at,
      metadata: approval.metadata,
    },
    entity_details: entityDetails,
  });
}
