import { useState } from 'react';

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserCog,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/ui';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ContactButtons } from '@/components/ui/ContactButtons';
import { Spinner } from '@/components/ui/Spinner';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useUpdateRecruitmentStageMutation } from '@/hooks/domain/recruitment/mutations/useUpdateRecruitmentStageMutation';
import type {
  EndorsementRecord,
  RecruitmentApplication,
  RecruitmentApplicationDetail,
} from '@/lib/domain/recruitment';
import { formatDateTime } from '@/lib/infrastructure';
import { RecruitmentEndorsementInspectSection } from '@/pages/admin/approvals/components/RecruitmentEndorsementInspectSection';

import { EndorsementActionDialog } from './EndorsementActionDialog';
import { OverrideEndorsementDialog } from './OverrideEndorsementDialog';
import { RecruitmentFollowUpDraftDialog } from './RecruitmentFollowUpDraftDialog';

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

const getEndorsementStatusBadge = (isApproved: boolean, isDeclined: boolean) => {
  if (isApproved) {
    return {
      variant: 'default' as const,
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      label: 'Endorsed',
    };
  }
  if (isDeclined) {
    return {
      variant: 'destructive' as const,
      icon: <XCircle className="h-3.5 w-3.5" />,
      label: 'Endorsement Declined',
    };
  }
  return {
    variant: 'secondary' as const,
    icon: <Clock className="h-3.5 w-3.5" />,
    label: 'Pending Leader Review',
  };
};

const getHistoryItemBadge = (isApproved: boolean, isDeclined: boolean, isCancelled: boolean) => {
  if (isApproved) return { variant: 'default' as const, label: 'Endorsed' };
  if (isDeclined) return { variant: 'destructive' as const, label: 'Declined' };
  if (isCancelled) return { variant: 'outline' as const, label: 'Cancelled / Superseded' };
  return { variant: 'secondary' as const, label: 'Pending Review' };
};

export interface DGroupEndorsementPanelProps {
  application: RecruitmentApplication;
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
  endorsementHistory?: RecruitmentApplicationDetail['dgroup_endorsement_history'];
}

export function DGroupEndorsementPanel({
  application,
  endorsement,
  endorsementHistory = [],
}: DGroupEndorsementPanelProps) {
  const [isResending, setIsResending] = useState(false);
  const [isConfirmResendOpen, setIsConfirmResendOpen] = useState(false);
  const [actionDialogMode, setActionDialogMode] = useState<'change_leader' | 're_request' | null>(
    null,
  );
  const [isOverrideDialogOpen, setIsOverrideDialogOpen] = useState(false);
  const [isLeaderDraftOpen, setIsLeaderDraftOpen] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);

  const { can } = useAdminAuthQuery();
  const updateStageMutation = useUpdateRecruitmentStageMutation();

  const canManageEndorsement = can('canManageRecruitment');
  const canOverrideEndorsement = can('canOverrideRecruitmentEndorsement');

  const isApproved =
    endorsement?.status === 'approved' ||
    Boolean(application.dgroup_approval_id && endorsement?.attestation_answers);
  const isDeclined = endorsement?.status === 'rejected';
  const isDeployed = application.status === 'deployed';
  const isPending = !isApproved && !isDeclined && !isDeployed;
  const canResend = canManageEndorsement && isPending && application.status === 'active';
  const canFillOutOverride = canOverrideEndorsement && isPending && application.status === 'active';
  const overrideInfo = endorsement?.overridden_by_admin
    ? {
        overriddenByEmail: endorsement.overridden_by_email,
        overriddenAt: endorsement.overridden_at,
        overrideReason: endorsement.override_reason ?? endorsement.decision_notes,
      }
    : null;

  const handleResendMagicLink = async () => {
    setIsResending(true);
    try {
      await updateStageMutation.mutateAsync({
        action: 'resend_endorsement',
        application_id: application.id,
      });
      toast.success(
        `A fresh secure endorsement link has been emailed to ${application.dgroup_info.leader_email}.`,
      );
      setIsConfirmResendOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Please try again later.'));
    }
    setIsResending(false);
  };

  const hasMultipleAttempts = endorsementHistory.length > 1;

  return (
    <div className="space-y-4">
      {/* Leader & DGroup Overview Card */}
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary shrink-0" />
            <div>
              <h3 className="font-heading text-base font-bold text-text">
                DGroup & Leader Information
              </h3>
              <p className="text-xs text-muted">
                Applicant’s declared discipleship group and leader contact details.
              </p>
            </div>
          </div>

          {(() => {
            const badge = getEndorsementStatusBadge(isApproved, isDeclined);
            return (
              <Badge variant={badge.variant} className="gap-1.5">
                {badge.icon}
                <span>{badge.label}</span>
              </Badge>
            );
          })()}
        </div>

        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div>
            <span className="text-muted">Leader Name:</span>
            <p className="font-semibold text-text mt-0.5">{application.dgroup_info.leader_name}</p>
          </div>
          <div>
            <span className="text-muted">Leader Email:</span>
            <p className="font-semibold text-text mt-0.5 flex items-center gap-1.5 truncate">
              <Mail className="h-3.5 w-3.5 text-muted shrink-0" />
              {application.dgroup_info.leader_email ? (
                <a
                  href={`mailto:${application.dgroup_info.leader_email}`}
                  className="truncate hover:text-primary hover:underline"
                >
                  {application.dgroup_info.leader_email}
                </a>
              ) : (
                <span className="truncate">None provided</span>
              )}
            </p>
          </div>
          <div>
            <span className="text-muted">Leader Contact:</span>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <p className="font-semibold text-text flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-muted shrink-0" />
                <span>{application.dgroup_info.leader_phone || 'None provided'}</span>
              </p>
              {(application.dgroup_info.leader_phone || application.dgroup_info.leader_email) && (
                <ContactButtons
                  phone={application.dgroup_info.leader_phone || undefined}
                  email={application.dgroup_info.leader_email || undefined}
                  size="sm"
                  variant="icon"
                />
              )}
            </div>
          </div>
          <div>
            <span className="text-muted">Constant DGroup Attendee:</span>
            <p className="font-semibold text-text mt-0.5">
              {application.dgroup_info.is_constant_attendee ? 'Yes' : 'No'}
            </p>
          </div>
          <div>
            <span className="text-muted">DGroup Member Since:</span>
            <p className="font-semibold text-text mt-0.5">{application.dgroup_info.member_since}</p>
          </div>
          <div>
            <span className="text-muted">Already a DGroup Leader:</span>
            <p className="font-semibold text-text mt-0.5">
              {application.dgroup_info.is_dgroup_leader ? 'Yes' : 'No'}
            </p>
          </div>
          {endorsement?.decided_at && (
            <div>
              <span className="text-muted">Decision Date:</span>
              <p className="font-semibold text-text mt-0.5">
                {formatDateTime(endorsement.decided_at)}
              </p>
            </div>
          )}
        </div>

        {canManageEndorsement && application.status === 'active' && !isDeployed && isApproved && (
          <div className="flex justify-end border-t border-border pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActionDialogMode('change_leader')}
              className="gap-1.5 w-full sm:w-auto"
            >
              <UserCog className="h-3.5 w-3.5" />
              <span>Change DGroup Leader</span>
            </Button>
          </div>
        )}
      </div>

      {/* Endorsed State: Render Questionnaire Responses */}
      {isApproved && endorsement?.attestation_answers && (
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-2xs">
          <RecruitmentEndorsementInspectSection
            attestationAnswers={endorsement.attestation_answers}
            overrideInfo={overrideInfo}
          />
        </div>
      )}

      {/* Pending State Card */}
      {isPending && (
        <div className="space-y-3.5 rounded-2xl border border-secondary/30 bg-secondary/10 p-4 shadow-2xs sm:p-5">
          <div className="space-y-1">
            <h4 className="flex items-center gap-1.5 font-heading text-sm font-bold text-text">
              <Clock className="h-4 w-4 shrink-0 text-secondary" />
              Awaiting DGroup Leader Endorsement
            </h4>
            <p className="text-xs leading-relaxed text-muted">
              A secure endorsement link was automatically sent to{' '}
              <strong className="break-all text-text">
                {application.dgroup_info.leader_email}
              </strong>
              . Once submitted, their character observations and recommendation will appear here.
            </p>
          </div>

          {(canFillOutOverride ||
            (canManageEndorsement && application.status === 'active') ||
            canResend) && (
            <div className="flex flex-col gap-2 border-t border-secondary/20 pt-3 sm:flex-row sm:flex-wrap sm:items-center [&>button]:w-full sm:[&>button]:w-auto">
              {canFillOutOverride && (
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => setIsOverrideDialogOpen(true)}
                  className="shrink-0 gap-1.5"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Override &amp; Fill Out</span>
                </Button>
              )}

              {canManageEndorsement && application.status === 'active' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActionDialogMode('change_leader')}
                  className="shrink-0 gap-1.5"
                >
                  <UserCog className="h-3.5 w-3.5" />
                  <span>Change DGroup Leader</span>
                </Button>
              )}

              {canResend && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsLeaderDraftOpen(true)}
                    className="shrink-0 gap-1.5"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Draft Leader Reminder</span>
                  </Button>

                  <Button
                    type="button"
                    variant="primaryOutline"
                    size="sm"
                    onClick={() => setIsConfirmResendOpen(true)}
                    disabled={isResending}
                    className="shrink-0 gap-1.5"
                  >
                    {isResending ? <Spinner size="sm" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    <span>Resend Endorsement Email</span>
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Declined State Card */}
      {isDeclined && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h4 className="font-heading text-sm font-bold text-danger flex items-center gap-1.5">
                <XCircle className="h-4 w-4 shrink-0" />
                Endorsement Declined by Leader
              </h4>
              <p className="text-xs text-text mt-1">
                The DGroup Leader indicated they cannot endorse this applicant at this time.
              </p>
            </div>

            {canManageEndorsement && application.status === 'active' && (
              <Button
                variant="default"
                size="sm"
                onClick={() => setActionDialogMode('re_request')}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Request Endorsement Again</span>
              </Button>
            )}
          </div>

          {endorsement?.decision_notes && (
            <div className="rounded-xl border border-border bg-background p-3 text-xs">
              <span className="font-semibold text-text">Leader Notes:</span>
              <p className="mt-1 text-muted whitespace-pre-wrap">{endorsement.decision_notes}</p>
            </div>
          )}
        </div>
      )}

      {/* Endorsement History Section (Visible when > 1 attempt exists) */}
      {hasMultipleAttempts && (
        <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-2xs space-y-3">
          <button
            type="button"
            onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
            className="flex w-full items-center justify-between text-left focus:outline-none"
          >
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted shrink-0" />
              <h4 className="font-heading text-sm font-bold text-text">
                Endorsement History ({endorsementHistory.length} attempts)
              </h4>
            </div>
            {isHistoryExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted shrink-0" />
            )}
          </button>

          {isHistoryExpanded && (
            <div className="space-y-3 pt-2 border-t border-border">
              {endorsementHistory.map((item: EndorsementRecord, idx: number) => {
                const attemptNumber = endorsementHistory.length - idx;
                const isItemApproved = item.status === 'approved';
                const isItemDeclined = item.status === 'rejected';
                const isItemCancelled = item.status === 'cancelled';

                return (
                  <div
                    key={item.approval_id}
                    className="rounded-xl border border-border bg-background p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text">Attempt #{attemptNumber}</span>
                        {item.assigned_to_email && (
                          <span className="text-muted">({item.assigned_to_email})</span>
                        )}
                      </div>
                      {(() => {
                        const historyBadge = getHistoryItemBadge(
                          isItemApproved,
                          isItemDeclined,
                          isItemCancelled,
                        );
                        return <Badge variant={historyBadge.variant}>{historyBadge.label}</Badge>;
                      })()}
                    </div>

                    <div className="grid gap-1 sm:grid-cols-2 text-muted">
                      {item.created_at && (
                        <div>
                          <span>Requested: </span>
                          <span className="text-text font-medium">
                            {formatDateTime(item.created_at)}
                          </span>
                        </div>
                      )}
                      {item.decided_at && (
                        <div>
                          <span>Decided: </span>
                          <span className="text-text font-medium">
                            {formatDateTime(item.decided_at)}
                          </span>
                        </div>
                      )}
                    </div>

                    {item.decision_notes && (
                      <div className="rounded-lg bg-surface p-2 text-muted border border-border mt-1">
                        <span className="font-semibold text-text">Notes: </span>
                        <span className="whitespace-pre-wrap">{item.decision_notes}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {canResend && (
        <ConfirmDialog
          isOpen={isConfirmResendOpen}
          title="Resend Endorsement Email"
          description={
            <>
              Are you sure you want to resend the endorsement email to{' '}
              <strong className="text-text">{application.dgroup_info.leader_name}</strong> at{' '}
              <strong className="text-text">{application.dgroup_info.leader_email}</strong>? This
              will dispatch a fresh magic link to their inbox.
            </>
          }
          confirmLabel="Resend Email"
          confirmLoadingLabel="Resending..."
          confirmVariant="default"
          isPending={isResending}
          onConfirm={handleResendMagicLink}
          onCancel={() => setIsConfirmResendOpen(false)}
        />
      )}

      {/* Action Dialog for Change Leader or Re-Request */}
      {actionDialogMode && (
        <EndorsementActionDialog
          isOpen={Boolean(actionDialogMode)}
          onClose={() => setActionDialogMode(null)}
          applicationId={application.id}
          applicantName={application.full_name}
          mode={actionDialogMode}
          initialLeaderName={application.dgroup_info.leader_name}
          initialLeaderEmail={application.dgroup_info.leader_email}
          initialLeaderPhone={application.dgroup_info.leader_phone}
          isEndorsed={isApproved}
        />
      )}

      {/* Admin Override Fill-Out Dialog */}
      {isOverrideDialogOpen && (
        <OverrideEndorsementDialog
          open={isOverrideDialogOpen}
          onClose={() => setIsOverrideDialogOpen(false)}
          approvalId={application.dgroup_approval_id}
          applicationId={application.id}
          applicantName={application.full_name}
          leaderName={application.dgroup_info.leader_name}
          leaderEmail={application.dgroup_info.leader_email}
        />
      )}

      {/* AI Leader Reminder Draft Dialog */}
      {isLeaderDraftOpen && (
        <RecruitmentFollowUpDraftDialog
          isOpen={isLeaderDraftOpen}
          onClose={() => setIsLeaderDraftOpen(false)}
          applicationId={application.id}
          mode="endorsement_reminder"
          recipientName={application.dgroup_info.leader_name || 'DGroup Leader'}
          applicantName={application.nickname || application.first_name || application.full_name}
          recipientPhone={application.dgroup_info.leader_phone}
          recipientEmail={application.dgroup_info.leader_email}
        />
      )}
    </div>
  );
}
