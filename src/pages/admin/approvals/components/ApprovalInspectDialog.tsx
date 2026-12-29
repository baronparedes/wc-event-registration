import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';

import { AlertBanner, Avatar, Badge, Button, Dialog } from '@/components/ui';
import {
  type ApprovalRequest,
  type SlodUserItem,
  getApproverRoleLabel,
} from '@/lib/domain/approvals';

import { ApprovalReviewerDelegationSection } from './ApprovalReviewerDelegationSection';
import { FormRegistrationInspectSection } from './FormRegistrationInspectSection';
import { LongLeaveInspectSection } from './LongLeaveInspectSection';
import { RecruitmentEndorsementInspectSection } from './RecruitmentEndorsementInspectSection';
import {
  getApprovalEntityTypeBadgeVariant,
  getApprovalEntityTypeLabel,
  getApprovalStatusBadgeVariant,
} from './helpers';

export interface ApprovalInspectDialogProps {
  request: ApprovalRequest | null;
  onClose: () => void;
  canDelegate?: boolean;
  canDecide?: boolean;
  canOverrideEndorsement?: boolean;
  onOpenEndorsementOverride?: () => void;
  isOverrideDecision?: boolean;
  isSuperAdminProtected?: boolean;
  slodUsers: SlodUserItem[];
  isLoadingSlod: boolean;
  delegatedEmail: string;
  onDelegatedEmailChange: (val: string) => void;
  onDelegate: () => void;
  isDelegating: boolean;
  decisionNotes: string;
  onDecisionNotesChange: (val: string) => void;
  onDecision: (decision: 'approved' | 'rejected') => void;
  isSubmitting: boolean;
  attestationAnswers: Record<string, unknown> | null;
}

export function ApprovalInspectDialog({
  request,
  onClose,
  canDelegate = true,
  canDecide = true,
  canOverrideEndorsement = false,
  onOpenEndorsementOverride,
  isOverrideDecision = false,
  isSuperAdminProtected = false,
  slodUsers,
  isLoadingSlod,
  delegatedEmail,
  onDelegatedEmailChange,
  onDelegate,
  isDelegating,
  decisionNotes,
  onDecisionNotesChange,
  onDecision,
  isSubmitting,
  attestationAnswers,
}: ApprovalInspectDialogProps) {
  if (!request) return null;

  const isPending = request.status === 'pending';
  const isEndorsement = request.entity_type === 'recruitment_endorsement';
  const isPendingEndorsement = isPending && isEndorsement;
  const endorsementOverrideInfo =
    isEndorsement && request.metadata?.overridden_by_admin
      ? {
          overriddenByEmail:
            typeof request.metadata.overridden_by_email === 'string'
              ? request.metadata.overridden_by_email
              : request.decided_by_email,
          overriddenAt:
            typeof request.metadata.overridden_at === 'string'
              ? request.metadata.overridden_at
              : request.decided_at,
          overrideReason:
            typeof request.metadata.override_reason === 'string'
              ? request.metadata.override_reason
              : request.decision_notes,
        }
      : null;

  return (
    <Dialog isOpen={Boolean(request)} onClose={onClose} size="4xl">
      <Dialog.Header>
        <div className="flex items-center gap-2">
          <Dialog.Title className="flex flex-wrap items-center gap-2.5 text-lg font-heading font-bold text-text">
            {request.title}
            <Badge variant={getApprovalEntityTypeBadgeVariant(request.entity_type)}>
              {getApprovalEntityTypeLabel(request.entity_type)}
            </Badge>
            <Badge variant={getApprovalStatusBadgeVariant(request.status)}>{request.status}</Badge>
          </Dialog.Title>
        </div>
        <Dialog.Description className="text-xs text-muted">
          Review request details and apply administrative decisions.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4 py-3">
        {/* Requester Profile with Avatar */}
        <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-background p-3.5 shadow-xs">
          <Avatar
            name={request.requester_name}
            avatarObjectKey={request.requester_avatar_object_key}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted block">
              Requester
            </span>
            <p className="font-heading font-bold text-text text-base truncate">
              {request.requester_name}
            </p>
            {request.requester_email && (
              <p className="text-xs text-muted truncate">{request.requester_email}</p>
            )}
          </div>
        </div>

        {/* Reviewer Assignment & Delegation (Pending Only, Admin Only) */}
        {isPending && canDelegate && (
          <ApprovalReviewerDelegationSection
            request={request}
            slodUsers={slodUsers}
            delegatedEmail={delegatedEmail}
            onDelegatedEmailChange={onDelegatedEmailChange}
            onDelegate={onDelegate}
            isDelegating={isDelegating}
            isLoadingSlod={isLoadingSlod}
          />
        )}

        {/* Long Leave Request Details Grouped by Category */}
        {request.entity_type === 'service_excuse' && <LongLeaveInspectSection request={request} />}

        {/* Form Registration Details Grouped by Category */}
        {request.entity_type === 'form_submission' && (
          <FormRegistrationInspectSection request={request} />
        )}

        {/* Generic Metadata overview (Endorsements Application ID & any unhandled entities) */}
        {request.metadata &&
          request.entity_type !== 'service_excuse' &&
          request.entity_type !== 'form_submission' &&
          (() => {
            const isEndorsement = request.entity_type === 'recruitment_endorsement';
            const displayEntries = Object.entries(request.metadata).filter(
              ([key, val]) =>
                ![
                  'form_field_id',
                  'field_key',
                  'access_token',
                  'token_expires_at',
                  'token',
                  ...(isEndorsement
                    ? [
                        'attestation_answers',
                        'overridden_by_admin',
                        'overridden_by_email',
                        'overridden_at',
                        'override_reason',
                      ]
                    : []),
                ].includes(key) &&
                val != null &&
                val !== '',
            );
            if (displayEntries.length === 0) return null;
            return (
              <div className="rounded-xl border border-border bg-background p-4 text-xs">
                <div className="font-heading font-semibold text-text mb-2">Request Details</div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                  {displayEntries.map(([key, val]) => {
                    const isComplex = typeof val === 'object' && val !== null;
                    let valueContent;
                    if (!isComplex) {
                      valueContent = <span className="break-all">{String(val)}</span>;
                    } else if (Array.isArray(val)) {
                      valueContent = (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {val.map((item, idx) => (
                            <Badge key={idx} variant="outline" className="text-xs">
                              {String(item)}
                            </Badge>
                          ))}
                        </div>
                      );
                    } else {
                      valueContent = (
                        <div className="mt-1 space-y-1.5 rounded-lg border border-border bg-surface p-2.5 text-xs">
                          {Object.entries(val as Record<string, unknown>).map(
                            ([subKey, subVal]) => (
                              <div
                                key={subKey}
                                className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1 border-b border-border/50 pb-1.5 last:border-b-0 last:pb-0"
                              >
                                <span className="text-muted capitalize shrink-0">
                                  {subKey.replace(/_/g, ' ')}:
                                </span>
                                <span className="font-semibold text-text break-words sm:text-right">
                                  {typeof subVal === 'object'
                                    ? JSON.stringify(subVal)
                                    : String(subVal ?? '—')}
                                </span>
                              </div>
                            ),
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={key} className={isComplex ? 'col-span-full' : 'min-w-0'}>
                        <dt className="text-muted capitalize">{key.replace(/_/g, ' ')}</dt>
                        <dd className="font-medium text-text mt-0.5 min-w-0 break-words">
                          {valueContent}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            );
          })()}

        {/* Endorsement Questionnaire Results Grouped by Approval Sequence */}
        {isEndorsement && attestationAnswers && (
          <RecruitmentEndorsementInspectSection
            attestationAnswers={attestationAnswers}
            overrideInfo={endorsementOverrideInfo}
          />
        )}

        {/* Decision Record */}
        {!isPending && (
          <div className="rounded-xl border border-border bg-surface p-4 text-xs">
            <div className="font-heading font-semibold text-text">Decision Record</div>
            <div className="mt-1 text-muted">
              Decided by {request.decided_by_email || 'Administrator'} on{' '}
              {request.decided_at && new Date(request.decided_at).toLocaleString()}
            </div>
            {request.decision_notes && (
              <div className="mt-2 text-text">
                <span className="font-semibold">Notes:</span> {request.decision_notes}
              </div>
            )}
          </div>
        )}

        {/* Pending Endorsement Override Notice */}
        {isPendingEndorsement && canOverrideEndorsement && (
          <AlertBanner
            variant="warning"
            title="DGroup Leader Endorsement Required"
            description="DGroup endorsements are normally completed by the DGroup Leader via their email link. Because you have override permission, you can fill out and submit the endorsement questionnaire on the leader’s behalf."
          />
        )}

        {isPendingEndorsement && !canOverrideEndorsement && (
          <div className="rounded-xl border border-border bg-surface-subtle p-3.5 text-xs text-muted">
            DGroup endorsements must be completed by the DGroup Leader via their email link, or
            overridden by an administrator with endorsement override permission.
          </div>
        )}

        {/* Explicit Admin Override Warning (non-endorsement approvals) */}
        {isPending && !isPendingEndorsement && canDecide && isOverrideDecision && (
          <AlertBanner
            variant="warning"
            title="Overriding Assigned Approver"
            description={(() => {
              let targetLabel = 'another approver';
              if (request.assigned_to_email) {
                const matchedSlod = slodUsers.find(
                  (u) => u.email.toLowerCase() === request.assigned_to_email?.toLowerCase(),
                );
                targetLabel = matchedSlod?.name
                  ? `${matchedSlod.name} (${request.assigned_to_email})`
                  : request.assigned_to_email;
              } else if (request.assigned_to_role) {
                targetLabel = `the ${getApproverRoleLabel(request.assigned_to_role)} role`;
              }
              return `This request is assigned to ${targetLabel}. Approving or declining here will override the assigned approver on their behalf.`;
            })()}
          />
        )}

        {/* Decision Notes Input (non-endorsement approvals) */}
        {isPending && !isPendingEndorsement && canDecide && (
          <div>
            <label
              htmlFor="admin-decision-notes"
              className="block text-xs font-semibold text-text mb-1"
            >
              {isOverrideDecision
                ? 'Override Decision Notes (Recommended for overrides, required if declining)'
                : 'Decision Notes (Optional for approval, required if declining)'}
            </label>
            <textarea
              id="admin-decision-notes"
              rows={3}
              value={decisionNotes}
              onChange={(e) => onDecisionNotesChange(e.target.value)}
              placeholder="Enter any guidance, conditional notes, or decline reason..."
              disabled={isSubmitting}
              className="block w-full resize-none rounded-xl border border-border bg-surface p-3 text-sm text-text placeholder:text-muted shadow-xs focus:border-primary focus:outline-hidden"
            />
          </div>
        )}

        {isPending && !isPendingEndorsement && !canDecide && (
          <div className="rounded-xl border border-border bg-surface-subtle p-3.5 text-xs text-muted">
            {(() => {
              if (isSuperAdminProtected) {
                return 'This request is assigned to a Super Admin. Only a Super Admin can approve, decline, or reassign it.';
              }
              if (request.assigned_to_email) {
                return `This request is delegated to ${request.assigned_to_email}. Only administrators or the assigned reviewer can approve or decline it.`;
              }
              return 'View-only access. Only administrators or an assigned reviewer can approve or decline this request.';
            })()}
          </div>
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button
          type="button"
          variant={
            (isPending && !isPendingEndorsement && canDecide) ||
            (isPendingEndorsement && canOverrideEndorsement)
              ? 'outline'
              : 'primaryOutline'
          }
          disabled={isSubmitting}
          onClick={onClose}
        >
          Close
        </Button>

        {isPendingEndorsement && canOverrideEndorsement && onOpenEndorsementOverride && (
          <Button
            type="button"
            variant="accent"
            disabled={isSubmitting}
            onClick={onOpenEndorsementOverride}
          >
            <ShieldAlert className="mr-1.5 h-4 w-4" />
            Override &amp; Fill Out Endorsement
          </Button>
        )}

        {isPending && !isPendingEndorsement && canDecide && (
          <>
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => onDecision('rejected')}
            >
              <XCircle className="mr-1.5 h-4 w-4" />
              {isOverrideDecision ? 'Override & Decline' : 'Decline'}
            </Button>

            <Button
              type="button"
              variant={isOverrideDecision ? 'accent' : 'default'}
              disabled={isSubmitting}
              onClick={() => onDecision('approved')}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              {isOverrideDecision ? 'Override & Approve' : 'Approve Request'}
            </Button>
          </>
        )}
      </Dialog.Footer>
    </Dialog>
  );
}
