import type { SupabaseClient } from '@supabase/supabase-js';

import { enqueueApprovalReviewEmail } from '@/shared/approvals.ts';
import type { Database, Json } from '@/shared/database.types.ts';
import { enqueueEmailNotification, triggerEmailProcessor } from '@/shared/emailQueue.ts';
import { toAbsoluteUrl } from '@/shared/emailTemplate.ts';
import {
  EMAIL_TEMPLATE_SLUGS,
  buildRecruitmentAgentFollowUpEmail,
  formatFollowUpMessageHtml,
} from '@/shared/emailTemplates/index.ts';
import {
  type AgentActionType,
  type ProposedPayload,
  extractUserGender,
  isOicRole,
  normalizeGenderValue,
} from '@/shared/recruitmentAgent/types.ts';

export interface ExecutorActor {
  userId: string;
  authorName: string;
  authorRole: string | null;
  avatarObjectKey: string | null;
}

export interface ExecuteProposalParams {
  supabase: SupabaseClient<Database>;
  proposal: Database['public']['Tables']['recruitment_agent_proposals']['Row'];
  effectivePayload: ProposedPayload;
  actor: ExecutorActor;
}

export interface ExecuteProposalResult {
  message: string;
  details: Record<string, unknown>;
}

const SCHEDULABLE_STEPS = new Set([2, 3, 4, 5]);

function getStepKeyForNumber(
  step: number,
): Database['public']['Tables']['recruitment_pipeline_transactions']['Insert']['step_key'] {
  switch (step) {
    case 1:
      return 'register';
    case 2:
      return 'interview';
    case 3:
      return 'orientation';
    case 4:
      return 'observation';
    case 5:
      return 'evaluation';
    case 6:
      return 'final_interview';
    case 7:
      return 'vmt_endorsement';
    case 8:
      return 'rfid_assignment';
    default:
      return 'deployment';
  }
}

function createAccessToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function resolveReviewerName(
  supabase: SupabaseClient<Database>,
  reviewerId: string | null | undefined,
  fallbackName: string | null | undefined,
): Promise<string | null> {
  if (!reviewerId) return null;
  const { data } = await supabase
    .from('users')
    .select('full_name')
    .eq('id', reviewerId)
    .maybeSingle();
  return data?.full_name ?? fallbackName ?? null;
}

async function insertStepNote(
  supabase: SupabaseClient<Database>,
  params: {
    applicationId: string;
    stepNumber: number;
    attemptNumber?: number;
    transactionId?: string | null;
    actor: ExecutorActor;
    content: string;
  },
) {
  await supabase.from('recruitment_step_notes').insert({
    application_id: params.applicationId,
    step_number: params.stepNumber,
    attempt_number: params.attemptNumber ?? 1,
    transaction_id: params.transactionId ?? null,
    author_id: params.actor.userId,
    author_name: params.actor.authorName,
    author_role: params.actor.authorRole,
    avatar_object_key: params.actor.avatarObjectKey,
    content: params.content,
  });
}

async function upsertScheduledStepTransaction(
  supabase: SupabaseClient<Database>,
  params: {
    applicationId: string;
    currentStep: number;
    stepNumber: number;
    scheduledAt: string | null;
    assignedReviewerId: string | null;
    assignedReviewerName: string | null;
    notes: string | null;
    actor: ExecutorActor;
  },
) {
  const { data: latestTx } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      'id, attempt_number, status, scheduled_at, assigned_reviewer_id, assigned_reviewer_name',
    )
    .eq('application_id', params.applicationId)
    .eq('step_number', params.stepNumber)
    .order('attempt_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  const isOpen = latestTx && !['completed', 'skipped', 'declined'].includes(latestTx.status);
  const stepKey = getStepKeyForNumber(params.stepNumber);
  const finalScheduledAt = params.scheduledAt ?? latestTx?.scheduled_at ?? null;
  const finalReviewerId = params.assignedReviewerId ?? latestTx?.assigned_reviewer_id ?? null;
  const finalReviewerName = params.assignedReviewerName ?? latestTx?.assigned_reviewer_name ?? null;

  if (latestTx && isOpen) {
    const { error } = await supabase
      .from('recruitment_pipeline_transactions')
      .update({
        status: 'scheduled',
        transaction_type: latestTx.scheduled_at ? 'rescheduled' : 'scheduled',
        scheduled_at: finalScheduledAt,
        assigned_reviewer_id: finalReviewerId,
        assigned_reviewer_name: finalReviewerName,
        notes: params.notes,
      })
      .eq('id', latestTx.id);
    if (error) throw new Error(`Failed to update step transaction: ${error.message}`);
    return { transactionId: latestTx.id, attemptNumber: latestTx.attempt_number };
  }

  const attemptNumber = (latestTx?.attempt_number ?? 0) + 1;
  const { data: inserted, error } = await supabase
    .from('recruitment_pipeline_transactions')
    .insert({
      application_id: params.applicationId,
      step_number: params.stepNumber,
      step_key: stepKey,
      attempt_number: attemptNumber,
      transaction_type: 'scheduled',
      from_step: params.currentStep,
      to_step: params.stepNumber,
      status: 'scheduled',
      scheduled_at: finalScheduledAt,
      assigned_reviewer_id: finalReviewerId,
      assigned_reviewer_name: finalReviewerName,
      notes: params.notes,
      rubric_data: {} as Json,
      created_by_user_id: params.actor.userId,
    })
    .select('id')
    .single();

  if (error || !inserted) {
    throw new Error(`Failed to create step transaction: ${error?.message ?? 'unknown error'}`);
  }
  return { transactionId: inserted.id, attemptNumber };
}

export async function executeAgentProposal(
  params: ExecuteProposalParams,
): Promise<ExecuteProposalResult> {
  const { supabase, proposal, effectivePayload, actor } = params;
  const actionType = proposal.action_type as AgentActionType;

  if (actionType === 'batch_schedule_orientation') {
    const appIds = effectivePayload.application_ids ?? [];
    if (appIds.length === 0) {
      throw new Error('At least one applicant must be selected for batch orientation scheduling');
    }
    const scheduledAt = effectivePayload.scheduled_at?.trim() || null;
    if (!scheduledAt) {
      throw new Error('Orientation date and time are required');
    }
    const reviewerId = effectivePayload.assigned_reviewer_id ?? null;
    const reviewerName = await resolveReviewerName(
      supabase,
      reviewerId,
      effectivePayload.assigned_reviewer_name,
    );

    const { data: apps, error } = await supabase
      .from('recruitment_applications')
      .select('id, current_step, status, full_name')
      .in('id', appIds)
      .eq('status', 'active');

    if (error) throw new Error(`Failed to fetch orientation cohort: ${error.message}`);
    const eligible = (apps ?? []).filter((a) => a.current_step === 3);
    if (eligible.length === 0) {
      throw new Error('No active Step 3 applicants found in the selected cohort');
    }

    for (const app of eligible) {
      await upsertScheduledStepTransaction(supabase, {
        applicationId: app.id,
        currentStep: app.current_step,
        stepNumber: 3,
        scheduledAt,
        assignedReviewerId: reviewerId,
        assignedReviewerName: reviewerName,
        notes: effectivePayload.notes?.trim() || 'Scheduled via Hub AI Recruitment Agent',
        actor,
      });
    }

    return {
      message: `Scheduled Step 3 Orientation for ${eligible.length} applicant${eligible.length === 1 ? '' : 's'}`,
      details: {
        scheduled_count: eligible.length,
        application_ids: eligible.map((a) => a.id),
        scheduled_at: scheduledAt,
        assigned_reviewer_id: reviewerId,
        assigned_reviewer_name: reviewerName,
      },
    };
  }

  // All other actions target a single application_id
  if (!proposal.application_id) {
    throw new Error('Proposal is missing target application_id');
  }

  const { data: application, error: appError } = await supabase
    .from('recruitment_applications')
    .select(
      'id, full_name, gender, email, desired_role, confirmed_role, current_step, status, application_type, dgroup_approval_id, dgroup_info',
    )
    .eq('id', proposal.application_id)
    .maybeSingle();

  if (appError || !application) {
    throw new Error('Target recruitment application not found');
  }

  switch (actionType) {
    case 'schedule_session':
    case 'assign_coach': {
      if (application.status !== 'active') {
        throw new Error('Cannot schedule or assign coach for an inactive application');
      }
      const stepNumber = effectivePayload.step_number ?? application.current_step;
      if (!SCHEDULABLE_STEPS.has(stepNumber)) {
        throw new Error(`Step ${stepNumber} is not a schedulable coaching step`);
      }

      const reviewerId = effectivePayload.assigned_reviewer_id ?? null;
      if (actionType === 'assign_coach' && !reviewerId) {
        throw new Error('Please select a coach before approving coach assignment');
      }
      const scheduledAt = effectivePayload.scheduled_at?.trim() || null;
      if (actionType === 'schedule_session' && !scheduledAt) {
        throw new Error('Please select a session date and time before approving');
      }

      let reviewerName: string | null;
      if (stepNumber === 2 && reviewerId) {
        const { data: reviewerRecord, error: reviewerError } = await supabase
          .from('users')
          .select('full_name, role, category, metadata')
          .eq('id', reviewerId)
          .maybeSingle();

        if (reviewerError || !reviewerRecord) {
          throw new Error('Selected interviewer was not found');
        }
        if (!isOicRole(reviewerRecord.role)) {
          throw new Error('Step 2 interviewers must be OICs only');
        }
        const applicantGender = normalizeGenderValue(application.gender);
        const reviewerGender = extractUserGender(reviewerRecord.metadata, reviewerRecord.category);
        if (!applicantGender || !reviewerGender || reviewerGender !== applicantGender) {
          throw new Error(
            'Step 2 interviewer must match the applicant demographic (Male to Male, Female to Female)',
          );
        }
        reviewerName = reviewerRecord.full_name;
      } else {
        reviewerName = await resolveReviewerName(
          supabase,
          reviewerId,
          effectivePayload.assigned_reviewer_name,
        );
      }

      const tx = await upsertScheduledStepTransaction(supabase, {
        applicationId: application.id,
        currentStep: application.current_step,
        stepNumber,
        scheduledAt,
        assignedReviewerId: reviewerId,
        assignedReviewerName: reviewerName,
        notes: effectivePayload.notes?.trim() || null,
        actor,
      });

      return {
        message:
          actionType === 'assign_coach'
            ? `Assigned ${reviewerName ?? 'coach'} to Step ${stepNumber} for ${application.full_name}`
            : `Scheduled Step ${stepNumber} for ${application.full_name}`,
        details: {
          application_id: application.id,
          step_number: stepNumber,
          transaction_id: tx.transactionId,
          scheduled_at: scheduledAt,
          assigned_reviewer_id: reviewerId,
          assigned_reviewer_name: reviewerName,
        },
      };
    }

    case 'send_follow_up_email': {
      const subject = effectivePayload.subject?.trim();
      const emailBody = effectivePayload.email_body?.trim();
      if (!subject || !emailBody) {
        throw new Error('Email subject and body are required');
      }

      const trackingUrl = toAbsoluteUrl('/recruitment');
      const emailContent = buildRecruitmentAgentFollowUpEmail({
        applicantName: application.full_name,
        subject,
        messageBody: emailBody,
        trackingUrl,
      });

      const enqueueResult = await enqueueEmailNotification(supabase, {
        recipient: application.email,
        category: 'approval',
        event_type: 'recruitment_agent_follow_up',
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
        template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_AGENT_FOLLOW_UP,
        metadata: {
          target_type: 'recruitment_agent_follow_up',
          application_id: application.id,
          title: emailContent.subject,
          applicant_name: application.full_name,
          message: emailBody.slice(0, 140),
          message_html: formatFollowUpMessageHtml(emailBody),
          action_url: trackingUrl,
          action_text: 'Track My Application',
        },
      });

      if (enqueueResult.error) {
        throw new Error(enqueueResult.error.message || 'Failed to enqueue follow-up email');
      }

      await triggerEmailProcessor(supabase);

      await insertStepNote(supabase, {
        applicationId: application.id,
        stepNumber: application.current_step,
        actor,
        content: `[Hub AI Follow-Up Sent] Subject: "${subject}" — dispatched to ${application.email}`,
      });

      return {
        message: `Queued follow-up email to ${application.full_name} (${application.email})`,
        details: {
          application_id: application.id,
          recipient_email: application.email,
          subject,
        },
      };
    }

    case 'resend_endorsement': {
      if (!application.dgroup_approval_id) {
        throw new Error('No DGroup endorsement request linked to this application');
      }
      const { data: approval } = await supabase
        .from('approval_requests')
        .select('id, status')
        .eq('id', application.dgroup_approval_id)
        .maybeSingle();

      if (!approval || approval.status !== 'pending') {
        throw new Error('DGroup endorsement is no longer pending');
      }

      const dgroupObj =
        application.dgroup_info && typeof application.dgroup_info === 'object'
          ? (application.dgroup_info as Record<string, unknown>)
          : {};
      const leaderEmail =
        typeof dgroupObj.leader_email === 'string' ? dgroupObj.leader_email.trim() : '';
      if (!leaderEmail) {
        throw new Error('Applicant is missing a valid DGroup leader email');
      }

      const newToken = createAccessToken();
      const { data: refreshed, error: refreshError } = await supabase
        .from('approval_requests')
        .update({
          access_token: newToken,
          token_expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
          token_used_at: null,
        })
        .eq('id', approval.id)
        .eq('status', 'pending')
        .select('id, access_token')
        .maybeSingle();

      if (refreshError || !refreshed) {
        throw new Error('Failed to refresh endorsement approval link');
      }

      const emailResult = await enqueueApprovalReviewEmail(supabase, {
        assignedToEmail: leaderEmail,
        subjectTitle: `Welcome Center Volunteer Endorsement - ${application.full_name}`,
        heading: 'DGroup Leader Endorsement Required',
        description: 'A member of your DGroup has applied to serve in the Welcome Center ministry.',
        details: [
          { label: 'Applicant', value: application.full_name },
          { label: 'Desired Role', value: application.desired_role },
        ],
        accessToken: refreshed.access_token,
        approvalId: refreshed.id,
      });

      if (!emailResult.success) {
        throw new Error('Failed to enqueue endorsement reminder email');
      }

      await insertStepNote(supabase, {
        applicationId: application.id,
        stepNumber: 1,
        actor,
        content: `[Hub AI Endorsement Nudge] Resent DGroup endorsement link to ${leaderEmail}`,
      });

      return {
        message: `Resent DGroup endorsement link to ${leaderEmail}`,
        details: {
          application_id: application.id,
          approval_id: refreshed.id,
          leader_email: leaderEmail,
        },
      };
    }

    case 'complete_step': {
      if (application.status !== 'active') {
        throw new Error('Cannot complete step on an inactive application');
      }
      const stepNumber = effectivePayload.step_number ?? application.current_step;
      if (stepNumber !== application.current_step) {
        throw new Error(
          `Applicant is currently on Step ${application.current_step}, not Step ${stepNumber}`,
        );
      }

      const { data: latestTx } = await supabase
        .from('recruitment_pipeline_transactions')
        .select('id, attempt_number, status, assigned_reviewer_id, assigned_reviewer_name')
        .eq('application_id', application.id)
        .eq('step_number', stepNumber)
        .order('attempt_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (SCHEDULABLE_STEPS.has(stepNumber) && !latestTx?.assigned_reviewer_id) {
        throw new Error(`Step ${stepNumber} cannot be completed without an assigned coach`);
      }

      // Compute next step respecting reactivation_orientation and Prayer Coach Step 6 rule
      const effectiveRole = application.confirmed_role ?? application.desired_role;
      let nextStep = stepNumber + 1;
      if (stepNumber === 3 && application.application_type === 'reactivation_orientation') {
        nextStep = 9;
      } else if (stepNumber === 5 && effectiveRole !== 'Prayer Coach') {
        nextStep = 7;
      }
      if (nextStep > 9) nextStep = 9;

      // Enforce DGroup endorsement gate before Step 4 or Step 9
      if (nextStep === 4 || nextStep === 9) {
        const { data: approval } = application.dgroup_approval_id
          ? await supabase
              .from('approval_requests')
              .select('status')
              .eq('id', application.dgroup_approval_id)
              .maybeSingle()
          : { data: null };

        if (
          approval?.status !== 'approved' &&
          application.application_type !== 'reactivation_orientation'
        ) {
          throw new Error(
            `DGroup Leader endorsement must be approved before advancing to Step ${nextStep}`,
          );
        }
      }

      const nowIso = new Date().toISOString();
      if (latestTx && !['completed', 'skipped', 'declined'].includes(latestTx.status)) {
        await supabase
          .from('recruitment_pipeline_transactions')
          .update({
            status: 'completed',
            transaction_type: 'completed',
            to_step: nextStep,
            completed_at: nowIso,
            notes: effectivePayload.notes?.trim() || null,
          })
          .eq('id', latestTx.id);
      } else {
        await supabase.from('recruitment_pipeline_transactions').insert({
          application_id: application.id,
          step_number: stepNumber,
          step_key: getStepKeyForNumber(stepNumber),
          attempt_number: (latestTx?.attempt_number ?? 0) + 1,
          transaction_type: 'completed',
          from_step: stepNumber,
          to_step: nextStep,
          status: 'completed',
          completed_at: nowIso,
          assigned_reviewer_id: latestTx?.assigned_reviewer_id ?? actor.userId,
          assigned_reviewer_name: latestTx?.assigned_reviewer_name ?? actor.authorName,
          notes: effectivePayload.notes?.trim() || null,
          rubric_data: {} as Json,
          created_by_user_id: actor.userId,
        });
      }

      const { error: updateAppError } = await supabase
        .from('recruitment_applications')
        .update({
          current_step: nextStep,
          updated_at: nowIso,
        })
        .eq('id', application.id);

      if (updateAppError) {
        throw new Error(`Failed to advance application step: ${updateAppError.message}`);
      }

      return {
        message: `Completed Step ${stepNumber} for ${application.full_name} (advanced to Step ${nextStep})`,
        details: {
          application_id: application.id,
          completed_step: stepNumber,
          next_step: nextStep,
        },
      };
    }

    case 'archive_applicant': {
      if (application.status === 'deployed') {
        throw new Error('Deployed applicants cannot be archived');
      }
      const archiveReason = effectivePayload.archive_reason?.trim();
      if (!archiveReason) {
        throw new Error('Archive reason is required');
      }

      const nowIso = new Date().toISOString();
      const { error: archiveError } = await supabase
        .from('recruitment_applications')
        .update({ status: 'archived', updated_at: nowIso })
        .eq('id', application.id);

      if (archiveError) {
        throw new Error(`Failed to archive applicant: ${archiveError.message}`);
      }

      await insertStepNote(supabase, {
        applicationId: application.id,
        stepNumber: application.current_step,
        actor,
        content: `Archived: ${archiveReason}`,
      });

      return {
        message: `Archived ${application.full_name}`,
        details: {
          application_id: application.id,
          archive_reason: archiveReason,
        },
      };
    }

    case 'screening_triage': {
      const summary = effectivePayload.triage_summary?.trim();
      if (!summary) {
        throw new Error('Screening triage summary is required');
      }
      const flagsText =
        effectivePayload.triage_flags && effectivePayload.triage_flags.length > 0
          ? `\nFlags: ${effectivePayload.triage_flags.join(', ')}`
          : '';
      const roleText = effectivePayload.recommended_role
        ? `\nSuggested Role Fit: ${effectivePayload.recommended_role}`
        : '';

      await insertStepNote(supabase, {
        applicationId: application.id,
        stepNumber: 1,
        actor,
        content: `[AI Screening Triage] ${summary}${flagsText}${roleText}`,
      });

      return {
        message: `Saved screening triage note on Step 1 for ${application.full_name}`,
        details: {
          application_id: application.id,
          triage_flags: effectivePayload.triage_flags ?? [],
          recommended_role: effectivePayload.recommended_role ?? null,
        },
      };
    }
  }
}
