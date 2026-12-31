import { useState } from 'react';

import {
  Archive,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  Pencil,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  Avatar,
  Badge,
  Button,
  FormInputField,
  FormSelectField,
  FormTextareaField,
  Spinner,
} from '@/components/ui';
import type {
  RecruitmentAgentActionType,
  RecruitmentAgentCategory,
  RecruitmentAgentPriority,
  RecruitmentAgentProposal,
  RecruitmentAgentProposedPayload,
  ReviewerUserItem,
} from '@/lib/domain/recruitment';

interface AgentProposalCardProps {
  proposal: RecruitmentAgentProposal;
  reviewers: ReviewerUserItem[];
  canApprove: boolean;
  isSelected: boolean;
  isResolving: boolean;
  onToggleSelect: (proposalId: string) => void;
  onApprove: (proposalId: string, editedPayload?: RecruitmentAgentProposedPayload) => void;
  onDismiss: (proposalId: string) => void;
  onOpenApplicant: (applicationId: string) => void;
}

const PRIORITY_BADGE_VARIANT: Record<
  RecruitmentAgentPriority,
  'destructive' | 'accent' | 'secondary'
> = {
  high: 'destructive',
  medium: 'accent',
  low: 'secondary',
};

const CATEGORY_LABELS: Record<RecruitmentAgentCategory, string> = {
  scheduling: 'Scheduling',
  follow_up: 'Follow-Up',
  progression: 'Progression',
  screening: 'Screening',
};

const ACTION_LABELS: Record<RecruitmentAgentActionType, string> = {
  schedule_session: 'Schedule Session',
  assign_coach: 'Assign Coach',
  batch_schedule_orientation: 'Batch Schedule Orientation',
  send_follow_up_email: 'Send Follow-Up Email',
  resend_endorsement: 'Resend DGroup Endorsement',
  complete_step: 'Complete Step',
  archive_applicant: 'Archive Applicant',
  screening_triage: 'Save Screening Triage',
};

function renderActionIcon(actionType: RecruitmentAgentActionType) {
  switch (actionType) {
    case 'schedule_session':
      return <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'assign_coach':
      return <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'batch_schedule_orientation':
      return <Users className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'send_follow_up_email':
      return <Mail className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'resend_endorsement':
      return <Send className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'complete_step':
      return <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />;
    case 'archive_applicant':
      return <Archive className="h-4 w-4 text-danger" aria-hidden="true" />;
    case 'screening_triage':
      return <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />;
  }
}

function isoToLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const manilaMs = date.getTime() + 8 * 60 * 60 * 1000;
  const shifted = new Date(manilaMs);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const min = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function localDatetimeInputToManilaIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  return `${trimmed}:00+08:00`;
}

function formatDisplayDateTime(iso?: string | null): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildViberHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9+]/g, '');
  if (!digits) return null;
  let normalized = digits;
  if (digits.startsWith('09')) {
    normalized = `+63${digits.slice(1)}`;
  } else if (digits.startsWith('63')) {
    normalized = `+${digits}`;
  }
  return `viber://chat?number=${encodeURIComponent(normalized)}`;
}

function getProposalStatusBadgeVariant(
  status: RecruitmentAgentProposal['status'],
): 'default' | 'destructive' | 'secondary' {
  if (status === 'executed') return 'default';
  if (status === 'failed') return 'destructive';
  return 'secondary';
}

export function AgentProposalCard({
  proposal,
  reviewers,
  canApprove,
  isSelected,
  isResolving,
  onToggleSelect,
  onApprove,
  onDismiss,
  onOpenApplicant,
}: AgentProposalCardProps) {
  const basePayload = proposal.edited_payload ?? proposal.proposed_payload;
  const [isEditing, setIsEditing] = useState(false);
  const [draftPayload, setDraftPayload] = useState<RecruitmentAgentProposedPayload>(basePayload);

  const isPending = proposal.status === 'pending';
  const effectiveStepNumber = draftPayload.step_number ?? proposal.applicant?.current_step;
  const isStep2Interview =
    (proposal.action_type === 'schedule_session' || proposal.action_type === 'assign_coach') &&
    effectiveStepNumber === 2;

  const eligibleReviewers = isStep2Interview
    ? reviewers.filter((r) => {
        const isOic = /\boic\b/i.test(r.role ?? '');
        const applicantGender = proposal.applicant?.gender ?? null;
        return isOic && Boolean(applicantGender) && r.gender === applicantGender;
      })
    : reviewers;

  const coachOptions = [
    { label: 'Unassigned (Assign on service day)', value: '' },
    ...eligibleReviewers.map((r) => ({ label: r.name, value: r.id })),
  ];

  const handleCopyViberText = async () => {
    const text = draftPayload.viber_sms_text || basePayload.viber_sms_text;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied Viber / SMS message to clipboard');
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const handleApproveClick = () => {
    const edited = isEditing ? draftPayload : undefined;
    onApprove(proposal.id, edited);
  };

  const viberHref = buildViberHref(proposal.applicant?.phone);

  return (
    <div
      className={`rounded-2xl border bg-surface p-4 transition-colors sm:p-5 ${
        isSelected ? 'border-primary ring-1 ring-primary/30' : 'border-border'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          {isPending && canApprove && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(proposal.id)}
              aria-label={`Select proposal: ${proposal.title}`}
              className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
          )}

          {proposal.applicant ? (
            <Avatar
              name={proposal.applicant.full_name}
              avatarObjectKey={proposal.applicant.avatar_object_key}
              size="md"
              className="shrink-0"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-primary">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={PRIORITY_BADGE_VARIANT[proposal.priority]} className="uppercase">
                {proposal.priority}
              </Badge>
              <Badge variant="outline">{CATEGORY_LABELS[proposal.category]}</Badge>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                {renderActionIcon(proposal.action_type)}
                {ACTION_LABELS[proposal.action_type]}
              </span>
            </div>

            <h3 className="text-sm font-semibold text-text sm:text-base">{proposal.title}</h3>

            {proposal.applicant && (
              <p className="text-xs text-muted">
                <span className="font-medium text-text">{proposal.applicant.full_name}</span>
                {' · '}
                {proposal.applicant.confirmed_role || proposal.applicant.desired_role}
                {' · '}Step {proposal.applicant.current_step}
              </p>
            )}

            {!proposal.applicant &&
              draftPayload.applicant_names &&
              draftPayload.applicant_names.length > 0 && (
                <p className="text-xs text-muted">
                  Cohort ({draftPayload.applicant_names.length}):{' '}
                  <span className="font-medium text-text">
                    {draftPayload.applicant_names.join(', ')}
                  </span>
                </p>
              )}

            <p className="text-sm leading-relaxed text-muted">{proposal.rationale}</p>
          </div>
        </div>

        {/* Status badge for non-pending items */}
        {!isPending && (
          <Badge
            variant={getProposalStatusBadgeVariant(proposal.status)}
            className="self-start capitalize"
          >
            {proposal.status}
          </Badge>
        )}
      </div>

      {/* Summary of proposed parameters when not editing */}
      {!isEditing && (
        <div className="mt-4 rounded-xl border border-border bg-surface-subtle p-3 text-xs text-text">
          {(proposal.action_type === 'schedule_session' ||
            proposal.action_type === 'assign_coach' ||
            proposal.action_type === 'batch_schedule_orientation') && (
            <div className="flex flex-wrap gap-x-6 gap-y-1.5">
              {draftPayload.step_number && (
                <span>
                  <span className="text-muted">Step:</span> Step {draftPayload.step_number}
                </span>
              )}
              {draftPayload.scheduled_at && (
                <span>
                  <span className="text-muted">Schedule:</span>{' '}
                  {formatDisplayDateTime(draftPayload.scheduled_at)}
                </span>
              )}
              <span>
                <span className="text-muted">Coach:</span>{' '}
                {draftPayload.assigned_reviewer_name || 'Unassigned'}
              </span>
            </div>
          )}

          {proposal.action_type === 'send_follow_up_email' && (
            <div className="space-y-2">
              <div>
                <span className="text-muted">Subject:</span>{' '}
                <span className="font-medium">{draftPayload.subject}</span>
              </div>
              <p className="whitespace-pre-line text-muted">{draftPayload.email_body}</p>
              {draftPayload.viber_sms_text && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyViberText()}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Copy Viber / SMS
                  </Button>
                  {viberHref && (
                    <a
                      href={viberHref}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Open Viber
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {proposal.action_type === 'resend_endorsement' && (
            <span>
              Will refresh the DGroup Leader endorsement link and re-send the review email.
            </span>
          )}

          {proposal.action_type === 'complete_step' && (
            <span>
              Will mark Step {draftPayload.step_number ?? proposal.applicant?.current_step} as
              completed and advance the applicant (enforcing coach &amp; endorsement gates).
            </span>
          )}

          {proposal.action_type === 'archive_applicant' && (
            <div>
              <span className="text-muted">Archive Reason:</span> {draftPayload.archive_reason}
            </div>
          )}

          {proposal.action_type === 'screening_triage' && (
            <div className="space-y-2">
              {draftPayload.triage_flags && draftPayload.triage_flags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draftPayload.triage_flags.map((flag) => (
                    <Badge key={flag} variant="secondary">
                      {flag}
                    </Badge>
                  ))}
                </div>
              )}
              <p className="whitespace-pre-line text-text">{draftPayload.triage_summary}</p>
              {draftPayload.recommended_role && (
                <p className="text-muted">
                  Suggested Role Fit:{' '}
                  <span className="font-medium text-text">{draftPayload.recommended_role}</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Inline Editor when editing */}
      {isEditing && isPending && (
        <div className="mt-4 space-y-3 rounded-xl border border-primary/40 bg-surface-subtle p-3.5">
          {(proposal.action_type === 'schedule_session' ||
            proposal.action_type === 'assign_coach' ||
            proposal.action_type === 'batch_schedule_orientation') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormInputField
                id={`proposal-schedule-${proposal.id}`}
                label="Session Date & Time (PHT)"
                type="datetime-local"
                value={isoToLocalDatetimeInput(draftPayload.scheduled_at)}
                onChange={(e) =>
                  setDraftPayload((prev) => ({
                    ...prev,
                    scheduled_at: localDatetimeInputToManilaIso(e.target.value),
                  }))
                }
              />
              <FormSelectField
                label={
                  isStep2Interview ? 'Assigned Interviewer (Same-Gender OIC)' : 'Assigned Coach'
                }
                placeholder=""
                value={draftPayload.assigned_reviewer_id ?? ''}
                onChange={(val) => {
                  const chosen = eligibleReviewers.find((r) => r.id === val);
                  setDraftPayload((prev) => ({
                    ...prev,
                    assigned_reviewer_id: val || null,
                    assigned_reviewer_name: chosen?.full_name ?? null,
                  }));
                }}
                options={coachOptions}
              />
            </div>
          )}

          {proposal.action_type === 'send_follow_up_email' && (
            <div className="space-y-3">
              <FormInputField
                id={`proposal-subject-${proposal.id}`}
                label="Email Subject"
                value={draftPayload.subject ?? ''}
                onChange={(e) => setDraftPayload((prev) => ({ ...prev, subject: e.target.value }))}
              />
              <FormTextareaField
                id={`proposal-body-${proposal.id}`}
                label="Email Body"
                rows={4}
                value={draftPayload.email_body ?? ''}
                onChange={(e) =>
                  setDraftPayload((prev) => ({ ...prev, email_body: e.target.value }))
                }
              />
              <FormTextareaField
                id={`proposal-viber-${proposal.id}`}
                label="Viber / SMS Copy (Optional)"
                rows={2}
                value={draftPayload.viber_sms_text ?? ''}
                onChange={(e) =>
                  setDraftPayload((prev) => ({ ...prev, viber_sms_text: e.target.value }))
                }
              />
            </div>
          )}

          {proposal.action_type === 'archive_applicant' && (
            <FormTextareaField
              id={`proposal-archive-${proposal.id}`}
              label="Archive Reason"
              rows={3}
              value={draftPayload.archive_reason ?? ''}
              onChange={(e) =>
                setDraftPayload((prev) => ({ ...prev, archive_reason: e.target.value }))
              }
            />
          )}

          {proposal.action_type === 'screening_triage' && (
            <FormTextareaField
              id={`proposal-triage-${proposal.id}`}
              label="Screening Triage Note (Saved to Step 1)"
              rows={4}
              value={draftPayload.triage_summary ?? ''}
              onChange={(e) =>
                setDraftPayload((prev) => ({ ...prev, triage_summary: e.target.value }))
              }
            />
          )}

          {(proposal.action_type === 'complete_step' ||
            proposal.action_type === 'resend_endorsement') && (
            <FormTextareaField
              id={`proposal-notes-${proposal.id}`}
              label="Reviewer Notes (Optional)"
              rows={2}
              value={draftPayload.notes ?? ''}
              onChange={(e) => setDraftPayload((prev) => ({ ...prev, notes: e.target.value }))}
            />
          )}
        </div>
      )}

      {/* Execution Error Banner */}
      {proposal.status === 'failed' && proposal.execution_error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{proposal.execution_error}</span>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {proposal.application_id && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenApplicant(proposal.application_id!)}
            >
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Open Applicant
            </Button>
          )}
          {isPending && canApprove && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsEditing((prev) => !prev)}
            >
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {isEditing ? 'Done Editing' : 'Edit Inline'}
            </Button>
          )}
        </div>

        {isPending && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isResolving}
              onClick={() => onDismiss(proposal.id)}
            >
              <X className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Dismiss
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={!canApprove || isResolving}
              title={
                canApprove
                  ? undefined
                  : `Requires ${proposal.required_permission} permission to execute`
              }
              onClick={handleApproveClick}
            >
              {isResolving ? (
                <Spinner size="sm" className="mr-1.5" aria-hidden="true" />
              ) : (
                <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              {canApprove ? 'Approve & Execute' : 'Manager Only'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
