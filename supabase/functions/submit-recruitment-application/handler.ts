import { createApprovalRequest, enqueueApprovalReviewEmail } from '../_shared/approvals.ts';
import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { enqueueEmailNotification, triggerEmailProcessor } from '../_shared/emailQueue.ts';
import {
  EMAIL_TEMPLATE_SLUGS,
  buildRecruitmentReceivedEmail,
} from '../_shared/emailTemplates/index.ts';
import { AVATAR_BUCKET, MAX_IMAGE_BYTES, decodeJpegDataUrl } from '../_shared/image.ts';
import { z } from '../_shared/validation.ts';
import { calculateAge, hasMinimumTenure, submitRecruitmentApplicationSchema } from './schemas.ts';

const surveyQuestionSchema = z.object({
  field_key: z.string().trim().min(1),
  is_active: z.boolean().optional().default(true),
  is_required: z.boolean().optional().default(true),
  correct_answer: z.enum(['true', 'false']),
});

const recruitmentSettingsSchema = z.object({
  is_recruitment_open: z.boolean(),
  eligibility_rules: z.object({
    min_age: z.number().int().min(0).default(18),
    max_age: z.number().int().min(0).default(45),
    requires_glc1_completed: z.boolean().default(true),
    min_dgroup_months: z.number().int().min(0).default(6),
  }),
  survey_questions: z.array(surveyQuestionSchema),
});

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function removeIncompleteApplication(
  supabase: ReturnType<typeof useEdgeHook> extends Promise<infer Guard>
    ? Guard extends { client: infer Client }
      ? Client
      : never
    : never,
  applicationId: string,
  approvalId?: string,
  avatarObjectKey?: string | null,
): Promise<void> {
  await supabase.from('recruitment_applications').delete().eq('id', applicationId);
  if (approvalId) {
    await supabase.from('approval_requests').delete().eq('id', approvalId);
  }
  if (avatarObjectKey) {
    try {
      await supabase.storage.from(AVATAR_BUCKET).remove([avatarObjectKey]);
    } catch (err) {
      console.warn('Failed to clean up avatar object on rollback:', err);
    }
  }
}

function hasRoleToken(rawRole: string | null | undefined, targetTokens: string[]): boolean {
  if (!rawRole) return false;
  const normalizedTargets = new Set(targetTokens.map((t) => t.toLowerCase()));
  return rawRole
    .split(/[/,]+/)
    .map((part) => part.trim().toLowerCase())
    .some((part) => normalizedTargets.has(part));
}

function getMetadataString(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];
  return typeof value === 'string' ? value.trim() : '';
}

export async function handleSubmitRecruitmentApplication(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'submit-recruitment-application',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canSubmitRecruitmentApplication',
    schema: submitRecruitmentApplicationSchema,
    publicRateLimit: {
      scope: 'submit-recruitment-application',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
  });

  if (!guard.valid) {
    return guard.response;
  }

  const application = guard.data;
  const supabase = guard.client;

  const { data: settingsRow, error: settingsError } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'recruitment')
    .maybeSingle();

  const settingsData = settingsRow?.value;

  if (settingsError || !settingsData) {
    console.error('Recruitment settings lookup failed:', settingsError);
    return jsonResponse(
      503,
      {
        success: false,
        error: 'Recruitment is temporarily unavailable',
        error_code: 'SETTINGS_UNAVAILABLE',
      },
      guard.corsHeaders,
    );
  }

  const settingsResult = recruitmentSettingsSchema.safeParse(settingsData);
  if (!settingsResult.success) {
    console.error('Recruitment settings are invalid:', settingsResult.error.flatten());
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Recruitment is temporarily unavailable',
        error_code: 'INVALID_SETTINGS',
      },
      guard.corsHeaders,
    );
  }

  const settings = settingsResult.data;
  const isRoleUpgrade = Boolean(application.upgrading_user_id);

  if (!isRoleUpgrade && !settings.is_recruitment_open) {
    return jsonResponse(
      403,
      {
        success: false,
        error: 'Recruitment applications are currently closed',
        error_code: 'RECRUITMENT_CLOSED',
      },
      guard.corsHeaders,
    );
  }

  // Validate desired_role against active recruitment-enabled roles in app_settings (skipped for role upgrades which lock to Prayer Coach)
  if (!isRoleUpgrade) {
    const { data: rolesRow } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'volunteer_roles')
      .maybeSingle();

    if (Array.isArray(rolesRow?.value) && rolesRow.value.length > 0) {
      const allowedRoles = (rolesRow.value as Array<Record<string, unknown>>)
        .filter((r) => r.is_active === true && r.is_recruitment_enabled === true && !r.deleted_at)
        .map((r) => String(r.key));

      if (allowedRoles.length > 0 && !allowedRoles.includes(application.desired_role)) {
        return jsonResponse(
          400,
          {
            success: false,
            error: `Role "${application.desired_role}" is not currently open for recruitment`,
            error_code: 'INVALID_DESIRED_ROLE',
          },
          guard.corsHeaders,
        );
      }
    }

    const age = calculateAge(application.date_of_birth);
    const {
      min_age: minAge,
      max_age: maxAge,
      min_dgroup_months: minDgroupMonths,
    } = settings.eligibility_rules;
    if (age < minAge || age > maxAge) {
      return jsonResponse(
        400,
        {
          success: false,
          error: `Applicants must be between ${minAge} and ${maxAge} years old`,
          error_code: 'AGE_REQUIREMENT_NOT_MET',
        },
        guard.corsHeaders,
      );
    }

    if (
      (settings.eligibility_rules.requires_glc1_completed &&
        application.spiritual_background.glc1_status !== 'Completed') ||
      !application.dgroup_info.is_constant_attendee ||
      !hasMinimumTenure(application.dgroup_info.member_since, minDgroupMonths)
    ) {
      return jsonResponse(
        400,
        {
          success: false,
          error:
            'Applicants must have completed GLC 1 and regularly attended a DGroup for the required period',
          error_code: 'MINISTRY_ELIGIBILITY_NOT_MET',
        },
        guard.corsHeaders,
      );
    }
  }

  const activeSurveyQuestions = settings.survey_questions.filter((question) => question.is_active);
  const expectedSurveyKeys = new Set(activeSurveyQuestions.map((question) => question.field_key));
  const submittedSurveyKeys = Object.keys(application.survey_answers);
  if (
    activeSurveyQuestions.length === 0 ||
    submittedSurveyKeys.some((fieldKey) => !expectedSurveyKeys.has(fieldKey)) ||
    activeSurveyQuestions.some(
      (question) => question.is_required && !(question.field_key in application.survey_answers),
    )
  ) {
    return jsonResponse(
      400,
      {
        success: false,
        error: 'Please answer all active survey questions',
        error_code: 'SURVEY_ANSWERS_INVALID',
      },
      guard.corsHeaders,
    );
  }

  const surveyScore = activeSurveyQuestions.reduce(
    (score, question) =>
      score + Number(application.survey_answers[question.field_key] === question.correct_answer),
    0,
  );
  const fullName = [application.first_name, application.middle_name, application.last_name]
    .filter((name): name is string => Boolean(name?.trim()))
    .join(' ');
  const now = new Date().toISOString();

  const applicationId = crypto.randomUUID();
  let avatarObjectKey: string | null = null;
  let uploadedNewAvatar = false;
  let resolvedReactivatingUserId: string | null = null;
  let resolvedApplicationType: 'new' | 'reactivation_full' | 'role_upgrade' = 'new';
  let resolvedSourceMemberRole: string | null = null;
  let resolvedDesiredRole = application.desired_role;
  let resolvedConfirmedRole: string | null = null;
  let resolvedAssignedRfid: string | null = null;
  let resolvedVmtRegistered = false;
  let resolvedCcfVmtId: string | null = null;
  let resolvedCcfVmtDate: string | null = null;

  if (application.upgrading_user_id) {
    const { data: targetUser, error: targetUserError } = await supabase
      .from('users')
      .select('id, is_active, role, member_id, metadata, avatar_object_key')
      .eq('id', application.upgrading_user_id)
      .maybeSingle();

    if (targetUserError || !targetUser) {
      return jsonResponse(
        404,
        {
          success: false,
          error: 'Target member record not found for dual-role upgrade',
          error_code: 'UPGRADE_MEMBER_NOT_FOUND',
        },
        guard.corsHeaders,
      );
    }

    if (!targetUser.is_active) {
      return jsonResponse(
        409,
        {
          success: false,
          error: 'Only active members can apply for a dual-role Prayer Coach upgrade',
          error_code: 'MEMBER_NOT_ACTIVE',
        },
        guard.corsHeaders,
      );
    }

    if (hasRoleToken(targetUser.role, ['Prayer Coach'])) {
      return jsonResponse(
        409,
        {
          success: false,
          error: 'Member already holds the Prayer Coach role',
          error_code: 'ALREADY_PRAYER_COACH',
        },
        guard.corsHeaders,
      );
    }

    const { data: existingActiveUpgrade } = await supabase
      .from('recruitment_applications')
      .select('id')
      .eq('reactivating_user_id', targetUser.id)
      .eq('application_type', 'role_upgrade')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();

    if (existingActiveUpgrade) {
      return jsonResponse(
        409,
        {
          success: false,
          error: 'An active dual-role Prayer Coach application already exists for this member',
          error_code: 'UPGRADE_ALREADY_ACTIVE',
        },
        guard.corsHeaders,
      );
    }

    const memberMetadata =
      targetUser.metadata &&
      typeof targetUser.metadata === 'object' &&
      !Array.isArray(targetUser.metadata)
        ? (targetUser.metadata as Record<string, unknown>)
        : {};
    const ccfVmtId = getMetadataString(memberMetadata, 'ccf_vmt_id') || null;
    const ccfVmtDateRaw = getMetadataString(memberMetadata, 'ccf_vmt_date');
    const ccfVmtDate = /^\d{4}-\d{2}-\d{2}$/.test(ccfVmtDateRaw) ? ccfVmtDateRaw : null;

    resolvedReactivatingUserId = targetUser.id;
    resolvedApplicationType = 'role_upgrade';
    resolvedSourceMemberRole = targetUser.role?.trim() || null;
    resolvedDesiredRole = 'Prayer Coach';
    resolvedConfirmedRole = 'Prayer Coach';
    resolvedAssignedRfid = targetUser.member_id || null;
    resolvedVmtRegistered = Boolean(ccfVmtId);
    resolvedCcfVmtId = ccfVmtId;
    resolvedCcfVmtDate = ccfVmtDate;
    if (targetUser.avatar_object_key) {
      avatarObjectKey = targetUser.avatar_object_key;
    }
  } else if (application.reactivating_user_id) {
    const { data: targetUser, error: targetUserError } = await supabase
      .from('users')
      .select('id, is_active, avatar_object_key')
      .eq('id', application.reactivating_user_id)
      .maybeSingle();

    if (targetUserError || !targetUser) {
      return jsonResponse(
        404,
        {
          success: false,
          error: 'Target deactivated member record not found',
          error_code: 'REACTIVATION_MEMBER_NOT_FOUND',
        },
        guard.corsHeaders,
      );
    }

    if (targetUser.is_active) {
      return jsonResponse(
        409,
        {
          success: false,
          error: 'Target member is already active',
          error_code: 'MEMBER_ALREADY_ACTIVE',
        },
        guard.corsHeaders,
      );
    }

    resolvedReactivatingUserId = targetUser.id;
    resolvedApplicationType = 'reactivation_full';
    if (targetUser.avatar_object_key) {
      avatarObjectKey = targetUser.avatar_object_key;
    }
  }

  if (application.avatar_image_base64?.trim()) {
    const imageBytes = decodeJpegDataUrl(application.avatar_image_base64.trim());
    if (!imageBytes || imageBytes.byteLength > MAX_IMAGE_BYTES) {
      return jsonResponse(
        400,
        {
          success: false,
          error: 'Image must be a valid JPEG 1 MB or smaller',
          error_code: 'INVALID_AVATAR_IMAGE',
        },
        guard.corsHeaders,
      );
    }

    avatarObjectKey = `avatars/recruitment/${applicationId}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(avatarObjectKey, imageBytes, {
        contentType: 'image/jpeg',
        cacheControl: '0',
        upsert: true,
      });

    if (uploadError) {
      console.error('Failed to upload applicant avatar:', uploadError);
      return jsonResponse(
        500,
        {
          success: false,
          error: 'Failed to upload applicant photo',
          error_code: 'AVATAR_UPLOAD_FAILED',
        },
        guard.corsHeaders,
      );
    }
    uploadedNewAvatar = true;
  }

  const { data: createdApplication, error: applicationError } = await supabase
    .from('recruitment_applications')
    .insert({
      id: applicationId,
      auth_user_id: null,
      application_type: resolvedApplicationType,
      reactivating_user_id: resolvedReactivatingUserId,
      source_member_role: resolvedSourceMemberRole,
      email: application.email,
      first_name: application.first_name,
      middle_name: application.middle_name || null,
      last_name: application.last_name,
      full_name: fullName,
      nickname: application.nickname,
      phone: application.phone,
      date_of_birth: application.date_of_birth,
      gender: application.gender,
      life_stage: application.life_stage,
      avatar_object_key: avatarObjectKey,
      desired_role: resolvedDesiredRole,
      confirmed_role: resolvedConfirmedRole,
      assigned_rfid_member_id: resolvedAssignedRfid,
      vmt_registered: resolvedVmtRegistered,
      ccf_vmt_id: resolvedCcfVmtId,
      ccf_vmt_date: resolvedCcfVmtDate,
      personal_details: application.personal_details,
      emergency_contact: application.emergency_contact,
      application_history: application.application_history,
      spiritual_background: application.spiritual_background,
      dgroup_info: application.dgroup_info,
      applicant_attested_at: now,
      survey_answers: application.survey_answers,
      survey_score: surveyScore,
      survey_total: activeSurveyQuestions.length,
      current_step: 2,
      status: 'active',
    })
    .select('id, access_token')
    .single();

  if (applicationError || !createdApplication) {
    console.error('Failed to create recruitment application:', applicationError);
    if (uploadedNewAvatar && avatarObjectKey) {
      await supabase.storage.from(AVATAR_BUCKET).remove([avatarObjectKey]);
    }
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Failed to submit application',
        error_code: 'APPLICATION_CREATE_FAILED',
      },
      guard.corsHeaders,
    );
  }

  const skipStep6ForRoleUpgrade =
    resolvedApplicationType === 'role_upgrade' &&
    hasRoleToken(resolvedSourceMemberRole, ['Usher', 'Backroom Support']);
  const needsPrayerCoachOnboarding =
    resolvedDesiredRole === 'Prayer Coach' && !skipStep6ForRoleUpgrade;
  let step6ToStep = 7;
  if (needsPrayerCoachOnboarding) {
    step6ToStep = 6;
  } else if (resolvedApplicationType === 'role_upgrade') {
    step6ToStep = 9;
  }
  const initialTransactions = [
    {
      application_id: createdApplication.id,
      step_number: 1,
      step_key: 'register' as const,
      attempt_number: 1,
      transaction_type: 'completed' as const,
      from_step: 1,
      to_step: 2,
      status: 'completed' as const,
      completed_at: now,
    },
    {
      application_id: createdApplication.id,
      step_number: 2,
      step_key: 'interview' as const,
      attempt_number: 1,
      transaction_type: 'scheduled' as const,
      from_step: 1,
      to_step: 2,
      status: 'pending' as const,
    },
    {
      application_id: createdApplication.id,
      step_number: 6,
      step_key: 'onboarding' as const,
      attempt_number: 1,
      transaction_type: needsPrayerCoachOnboarding ? ('scheduled' as const) : ('skipped' as const),
      from_step: 5,
      to_step: step6ToStep,
      status: needsPrayerCoachOnboarding ? ('pending' as const) : ('skipped' as const),
      ...(skipStep6ForRoleUpgrade
        ? {
            notes:
              'Onboarding skipped (existing Usher or Backroom Support member upgrading to Prayer Coach)',
          }
        : {}),
    },
    ...(resolvedApplicationType === 'role_upgrade'
      ? [
          {
            application_id: createdApplication.id,
            step_number: 7,
            step_key: 'vmt_registration' as const,
            attempt_number: 1,
            transaction_type: 'skipped' as const,
            from_step: skipStep6ForRoleUpgrade ? 5 : 6,
            to_step: 9,
            status: 'skipped' as const,
            notes: 'Skipped for active member dual-role Prayer Coach upgrade',
          },
          {
            application_id: createdApplication.id,
            step_number: 8,
            step_key: 'rfid_releasing' as const,
            attempt_number: 1,
            transaction_type: 'skipped' as const,
            from_step: skipStep6ForRoleUpgrade ? 5 : 6,
            to_step: 9,
            status: 'skipped' as const,
            notes: 'Skipped for active member dual-role Prayer Coach upgrade',
          },
        ]
      : []),
  ];

  const { error: transactionError } = await supabase
    .from('recruitment_pipeline_transactions')
    .insert(initialTransactions);

  if (transactionError) {
    console.error('Failed to create initial recruitment steps:', transactionError);
    await removeIncompleteApplication(
      supabase,
      createdApplication.id,
      undefined,
      uploadedNewAvatar ? avatarObjectKey : null,
    );
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Failed to submit application',
        error_code: 'PIPELINE_CREATE_FAILED',
      },
      guard.corsHeaders,
    );
  }

  const approvalResult = await createApprovalRequest(supabase, {
    entityType: 'recruitment_endorsement',
    entityId: createdApplication.id,
    title: `Welcome Center endorsement for ${fullName}`,
    summary: `Please review the Welcome Center volunteer application for ${fullName}.`,
    requesterName: fullName,
    requesterEmail: application.email,
    assignedToEmail: application.dgroup_info.leader_email,
    metadata: {
      application_id: createdApplication.id,
      avatar_object_key: avatarObjectKey || null,
    },
  });

  if (!approvalResult.success || !approvalResult.approval) {
    console.error('Failed to create DGroup endorsement request:', approvalResult.error);
    await removeIncompleteApplication(
      supabase,
      createdApplication.id,
      undefined,
      uploadedNewAvatar ? avatarObjectKey : null,
    );
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Failed to submit application',
        error_code: 'ENDORSEMENT_CREATE_FAILED',
      },
      guard.corsHeaders,
    );
  }

  const { error: linkError } = await supabase
    .from('recruitment_applications')
    .update({ dgroup_approval_id: approvalResult.approval.id })
    .eq('id', createdApplication.id);

  if (linkError) {
    console.error('Failed to link DGroup endorsement request:', linkError);
    await removeIncompleteApplication(
      supabase,
      createdApplication.id,
      approvalResult.approval.id,
      uploadedNewAvatar ? avatarObjectKey : null,
    );
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Failed to submit application',
        error_code: 'ENDORSEMENT_LINK_FAILED',
      },
      guard.corsHeaders,
    );
  }

  const emailResult = await enqueueApprovalReviewEmail(supabase, {
    assignedToEmail: application.dgroup_info.leader_email,
    subjectTitle: `Welcome Center Volunteer Endorsement - ${fullName}`,
    heading: 'DGroup Leader Endorsement Required',
    description: 'A member of your DGroup has applied to serve in the Welcome Center ministry.',
    details: [
      { label: 'Applicant', value: fullName },
      { label: 'Desired Role', value: application.desired_role },
    ],
    accessToken: approvalResult.approval.access_token,
    approvalId: approvalResult.approval.id,
  });

  if (!emailResult.success) {
    console.error('Failed to queue DGroup endorsement email');
    await removeIncompleteApplication(supabase, createdApplication.id, approvalResult.approval.id);
    return jsonResponse(
      500,
      {
        success: false,
        error: 'Failed to submit application',
        error_code: 'ENDORSEMENT_EMAIL_FAILED',
      },
      guard.corsHeaders,
    );
  }

  const appUrl = (
    Deno.env.get('APP_URL') ??
    Deno.env.get('SITE_URL') ??
    'http://localhost:5173'
  ).replace(/\/+$/, '');
  const trackingUrl = `${appUrl}/recruitment?token=${createdApplication.access_token}`;

  const emailData = buildRecruitmentReceivedEmail({
    firstName: application.first_name,
    fullName,
    desiredRole: application.desired_role,
    trackingUrl,
  });

  await enqueueEmailNotification(supabase, {
    recipient: application.email,
    category: 'approval',
    event_type: 'email_notification',
    template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_APPLICATION_RECEIVED,
    subject: emailData.subject,
    text: emailData.text,
    html: emailData.html,
    metadata: {
      target_type: 'recruitment_tracking',
      application_id: createdApplication.id,
      first_name: application.first_name,
      full_name: fullName,
      desired_role: application.desired_role,
      tracking_url: trackingUrl,
      action_url: trackingUrl,
      url: trackingUrl,
      access_token: createdApplication.access_token,
    },
  });
  await triggerEmailProcessor(supabase);

  return jsonResponse(
    201,
    {
      success: true,
      application_id: createdApplication.id,
      access_token: createdApplication.access_token,
      tracking_url: trackingUrl,
      current_step: 2,
      status: 'active',
    },
    guard.corsHeaders,
  );
}
