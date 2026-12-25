import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { logAdminAction } from '../_shared/security.ts';
import { z } from '../_shared/validation.ts';

const VALID_RECRUITMENT_ROLES = [
  'Prayer Coach',
  'Usher',
  'Backroom Support',
  'IMT Support',
  'VMT Support',
] as const;

const DEFAULT_ORIENTATION_SUNDAYS = 13;
const DEFAULT_FULL_RECRUITMENT_SUNDAYS = 26;

const startMemberReactivationSchema = z
  .object({
    user_id: z.string().uuid(),
    mode: z.enum(['orientation', 'bypass']),
    bypass_reason: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'bypass' && (!data.bypass_reason || data.bypass_reason.trim().length < 3)) {
      ctx.addIssue({
        code: 'custom',
        message: 'A bypass reason (at least 3 characters) is required to bypass reactivation rules',
        path: ['bypass_reason'],
      });
    }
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

const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function toManilaUtcDayIndex(date: Date): { dayIndex: number; dayOfWeek: number } | null {
  if (Number.isNaN(date.getTime())) return null;
  const formatted = MANILA_DATE_FORMATTER.format(date);
  const [yearStr, monthStr, dayStr] = formatted.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  return {
    dayIndex: Math.floor(utcMs / 86_400_000),
    dayOfWeek: new Date(utcMs).getUTCDay(),
  };
}

export function countSundaysSince(
  referenceIso: string | null | undefined,
  asOf: Date = new Date(),
): number {
  if (!referenceIso) return 0;
  const refDate = new Date(referenceIso);
  const refDay = toManilaUtcDayIndex(refDate);
  const asOfDay = toManilaUtcDayIndex(asOf);
  if (!refDay || !asOfDay) return 0;
  if (asOfDay.dayIndex <= refDay.dayIndex) return 0;

  const firstSundayIndex = refDay.dayIndex + (7 - refDay.dayOfWeek);
  if (firstSundayIndex > asOfDay.dayIndex) return 0;

  return Math.floor((asOfDay.dayIndex - firstSundayIndex) / 7) + 1;
}

function resolvePrimaryRecruitmentRole(rawRole: string | null | undefined): string {
  const parts = (rawRole ?? '')
    .split(/[/,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if ((VALID_RECRUITMENT_ROLES as readonly string[]).includes(part)) {
      return part;
    }
  }
  return 'Usher';
}

function resolveGender(
  metadata: Record<string, unknown>,
  category: string | null,
): 'Male' | 'Female' {
  const raw = String(metadata.gender ?? '')
    .trim()
    .toLowerCase();
  if (raw === 'female' || raw === 'f') return 'Female';
  if (raw === 'male' || raw === 'm') return 'Male';
  if ((category ?? '').trim().toLowerCase() === 'women') return 'Female';
  return 'Male';
}

function getMetadataString(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];
  return typeof value === 'string' ? value.trim() : '';
}

export async function handleStartMemberReactivation(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'start-member-reactivation',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canWriteAdminData',
    rateLimit: {
      scope: 'start-member-reactivation',
      windowMs: RATE_LIMIT_PRESETS.createMember.windowMs,
      maxHits: RATE_LIMIT_PRESETS.createMember.maxHits,
    },
    schema: startMemberReactivationSchema,
  });

  if (!guard.valid) return guard.response;

  const { user_id: targetUserId, mode, bypass_reason: bypassReason } = guard.data;
  const supabase = guard.client;

  const { data: member, error: memberError } = await supabase
    .from('users')
    .select(
      'id, member_id, is_active, first_name, last_name, full_name, nickname, email, phone, date_of_birth, role, category, metadata, avatar_object_key, created_at, last_activity',
    )
    .eq('id', targetUserId)
    .maybeSingle();

  if (memberError) {
    console.error('Failed to load member for reactivation:', memberError);
    return jsonResponse(
      500,
      { success: false, error: 'Failed to load member profile' },
      guard.corsHeaders,
    );
  }

  if (!member) {
    return jsonResponse(404, { success: false, error: 'Member not found' }, guard.corsHeaders);
  }

  if (member.is_active) {
    return jsonResponse(
      409,
      { success: false, error: 'Member is already active' },
      guard.corsHeaders,
    );
  }

  const { data: settingsRow } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'recruitment')
    .maybeSingle();

  const settingsObj =
    settingsRow?.value && typeof settingsRow.value === 'object' && !Array.isArray(settingsRow.value)
      ? (settingsRow.value as Record<string, unknown>)
      : {};
  const rulesObj =
    settingsObj.reactivation_rules &&
    typeof settingsObj.reactivation_rules === 'object' &&
    !Array.isArray(settingsObj.reactivation_rules)
      ? (settingsObj.reactivation_rules as Record<string, unknown>)
      : {};

  const orientationThreshold =
    typeof rulesObj.orientation_sundays_threshold === 'number' &&
    rulesObj.orientation_sundays_threshold >= 1
      ? Math.floor(rulesObj.orientation_sundays_threshold)
      : DEFAULT_ORIENTATION_SUNDAYS;
  const fullRecruitmentThreshold = Math.max(
    orientationThreshold,
    typeof rulesObj.full_recruitment_sundays_threshold === 'number' &&
      rulesObj.full_recruitment_sundays_threshold >= 1
      ? Math.floor(rulesObj.full_recruitment_sundays_threshold)
      : DEFAULT_FULL_RECRUITMENT_SUNDAYS,
  );

  const referenceIso =
    typeof member.last_activity === 'string' && member.last_activity.trim() !== ''
      ? member.last_activity
      : member.created_at;
  const sundaysInactive = countSundaysSince(referenceIso);
  let policyTier: 'full_recruitment' | 'orientation_only' | 'direct' = 'direct';
  if (sundaysInactive > fullRecruitmentThreshold) {
    policyTier = 'full_recruitment';
  } else if (sundaysInactive > orientationThreshold) {
    policyTier = 'orientation_only';
  }

  if (mode === 'bypass') {
    const { data: updatedUser, error: updateError } = await supabase
      .from('users')
      .update({ is_active: true })
      .eq('id', member.id)
      .eq('is_active', false)
      .select('id')
      .maybeSingle();

    if (updateError || !updatedUser) {
      console.error('Failed to reactivate member via bypass:', updateError);
      return jsonResponse(
        500,
        { success: false, error: 'Failed to reactivate member' },
        guard.corsHeaders,
      );
    }

    let authorName = 'Admin';
    if (guard.userId) {
      const { data: adminMember } = await supabase
        .from('users')
        .select('full_name')
        .eq('auth_user_id', guard.userId)
        .maybeSingle();
      if (adminMember?.full_name) {
        authorName = adminMember.full_name;
      }
    }

    let tierLabel = 'Direct';
    if (policyTier === 'full_recruitment') {
      tierLabel = 'Full Recruitment';
    } else if (policyTier === 'orientation_only') {
      tierLabel = 'Orientation';
    }

    const noteText = `Reactivated with policy bypass (${sundaysInactive} Sundays inactive; bypassed ${tierLabel} requirement): ${bypassReason!.trim()}`;
    const { error: noteError } = await supabase.rpc('add_member_note', {
      p_user_id: member.id,
      p_text: noteText,
      p_author_id: guard.userId ?? '',
      p_author_name: authorName,
    });
    if (noteError) {
      console.warn('Failed to append bypass note to member:', noteError);
    }

    await logAdminAction({
      adminClient: supabase,
      adminUserId: guard.userId,
      action: 'member_reactivation_bypass',
      resourceType: 'member',
      resourceId: member.id,
      metadata: {
        user_id: member.id,
        member_id: member.member_id,
        full_name: member.full_name,
        sundays_inactive: sundaysInactive,
        policy_tier: policyTier,
        orientation_threshold: orientationThreshold,
        full_recruitment_threshold: fullRecruitmentThreshold,
        bypass_reason: bypassReason!.trim(),
      },
    });

    return jsonResponse(
      200,
      {
        success: true,
        mode: 'bypass',
        user_id: member.id,
        sundays_inactive: sundaysInactive,
        policy_tier: policyTier,
      },
      guard.corsHeaders,
    );
  }

  // mode === 'orientation'
  const { data: existingApp, error: existingError } = await supabase
    .from('recruitment_applications')
    .select('id')
    .eq('reactivating_user_id', member.id)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingError) {
    console.error('Failed to check existing reactivation application:', existingError);
    return jsonResponse(
      500,
      { success: false, error: 'Failed to check existing reactivation status' },
      guard.corsHeaders,
    );
  }

  if (existingApp) {
    return jsonResponse(
      200,
      {
        success: true,
        mode: 'orientation',
        application_id: existingApp.id,
        already_exists: true,
        sundays_inactive: sundaysInactive,
      },
      guard.corsHeaders,
    );
  }

  const metadata =
    member.metadata && typeof member.metadata === 'object' && !Array.isArray(member.metadata)
      ? (member.metadata as Record<string, unknown>)
      : {};
  const resolvedRole = resolvePrimaryRecruitmentRole(member.role);
  const resolvedGender = resolveGender(metadata, member.category);
  const firstName = member.first_name?.trim() || member.full_name.split(' ')[0] || 'Member';
  const lastName =
    member.last_name?.trim() || member.full_name.split(' ').slice(1).join(' ') || 'Member';
  const nickname = member.nickname?.trim() || firstName;
  const email = member.email?.trim().toLowerCase() || `${member.member_id}@placeholder.local`;
  const phone = member.phone?.trim() || '09000000000';
  const dateOfBirth = member.date_of_birth || '1990-01-01';
  const lifeStage =
    member.category?.trim() || getMetadataString(metadata, 'civil_status') || 'Singles';
  const ccfVmtId = getMetadataString(metadata, 'ccf_vmt_id') || null;
  const ccfVmtDateRaw = getMetadataString(metadata, 'ccf_vmt_date');
  const ccfVmtDate = /^\d{4}-\d{2}-\d{2}$/.test(ccfVmtDateRaw) ? ccfVmtDateRaw : null;

  const { data: createdApp, error: createError } = await supabase
    .from('recruitment_applications')
    .insert({
      application_type: 'reactivation_orientation',
      reactivating_user_id: member.id,
      email,
      first_name: firstName,
      last_name: lastName,
      full_name: member.full_name,
      nickname,
      phone,
      date_of_birth: dateOfBirth,
      gender: resolvedGender,
      life_stage: lifeStage,
      avatar_object_key: member.avatar_object_key,
      desired_role: resolvedRole,
      confirmed_role: resolvedRole,
      personal_details: {
        occupation: getMetadataString(metadata, 'occupation') || 'Returning Volunteer',
      },
      emergency_contact: {
        name: 'On file',
        phone,
        relation: 'On file',
      },
      application_history: {
        is_first_time_applicant: false,
        previous_application_notes: `Orientation reactivation initiated after ${sundaysInactive} Sundays inactive.`,
      },
      spiritual_background: {
        ccf_member_since: '2020 Jan',
        glc1_status: 'Completed',
        glc2_status: 'None',
      },
      dgroup_info: {
        is_constant_attendee: true,
        member_since: getMetadataString(metadata, 'dgroup_member_since') || '2020 Jan',
        leader_name: getMetadataString(metadata, 'dgroup_leader') || 'On file',
        leader_email: getMetadataString(metadata, 'dgroup_leader_email') || email,
        leader_phone: getMetadataString(metadata, 'dgroup_leader_contact') || phone,
        is_dgroup_leader: getMetadataString(metadata, 'dgroup_status').toLowerCase() === 'leader',
      },
      survey_answers: {},
      survey_score: 0,
      survey_total: 0,
      current_step: 3,
      status: 'active',
      vmt_registered: Boolean(ccfVmtId),
      ccf_vmt_id: ccfVmtId,
      ccf_vmt_date: ccfVmtDate,
      assigned_rfid_member_id: member.member_id,
    })
    .select('id')
    .single();

  if (createError || !createdApp) {
    console.error('Failed to create orientation reactivation application:', createError);
    return jsonResponse(
      500,
      { success: false, error: 'Failed to create reactivation application' },
      guard.corsHeaders,
    );
  }

  const { error: txError } = await supabase.from('recruitment_pipeline_transactions').insert([
    {
      application_id: createdApp.id,
      step_number: 1,
      step_key: 'register',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 1,
      to_step: 3,
      status: 'skipped',
      notes: 'Skipped for returning member orientation reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 2,
      step_key: 'interview',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 1,
      to_step: 3,
      status: 'skipped',
      notes: 'Skipped for returning member orientation reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 3,
      step_key: 'orientation',
      attempt_number: 1,
      transaction_type: 'scheduled',
      from_step: 2,
      to_step: 3,
      status: 'pending',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 4,
      step_key: 'observation',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 3,
      to_step: 9,
      status: 'skipped',
      notes: 'Skipped for orientation-only reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 5,
      step_key: 'evaluation',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 3,
      to_step: 9,
      status: 'skipped',
      notes: 'Skipped for orientation-only reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 6,
      step_key: 'onboarding',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 3,
      to_step: 9,
      status: 'skipped',
      notes: 'Skipped for orientation-only reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 7,
      step_key: 'vmt_registration',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 3,
      to_step: 9,
      status: 'skipped',
      notes: 'Skipped for orientation-only reactivation',
      created_by_user_id: guard.userId ?? null,
    },
    {
      application_id: createdApp.id,
      step_number: 8,
      step_key: 'rfid_releasing',
      attempt_number: 1,
      transaction_type: 'skipped',
      from_step: 3,
      to_step: 9,
      status: 'skipped',
      notes: 'Skipped for orientation-only reactivation',
      created_by_user_id: guard.userId ?? null,
    },
  ]);

  if (txError) {
    console.error('Failed to seed orientation reactivation transactions:', txError);
    await supabase.from('recruitment_applications').delete().eq('id', createdApp.id);
    return jsonResponse(
      500,
      { success: false, error: 'Failed to initialize reactivation pipeline steps' },
      guard.corsHeaders,
    );
  }

  await logAdminAction({
    adminClient: supabase,
    adminUserId: guard.userId,
    action: 'start_member_reactivation',
    resourceType: 'member',
    resourceId: member.id,
    metadata: {
      user_id: member.id,
      member_id: member.member_id,
      full_name: member.full_name,
      application_id: createdApp.id,
      application_type: 'reactivation_orientation',
      sundays_inactive: sundaysInactive,
    },
  });

  return jsonResponse(
    201,
    {
      success: true,
      mode: 'orientation',
      application_id: createdApp.id,
      already_exists: false,
      sundays_inactive: sundaysInactive,
    },
    guard.corsHeaders,
  );
}
