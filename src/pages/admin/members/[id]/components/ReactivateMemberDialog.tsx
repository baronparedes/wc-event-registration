import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FormTextareaField } from '@/components/ui/FormTextareaField';
import type {
  ActiveMemberReactivationSummary,
  MemberReactivationPolicyEvaluation,
} from '@/lib/domain/recruitment';
import { formatDateOnly } from '@/lib/infrastructure';

const bypassFormSchema = z.object({
  bypass_reason: z
    .string()
    .trim()
    .min(3, 'Please provide a reason (at least 3 characters) for bypassing the reactivation policy')
    .max(1000, 'Bypass reason must be at most 1000 characters'),
});

type BypassFormValues = z.infer<typeof bypassFormSchema>;

export interface ReactivateMemberDialogProps {
  isOpen: boolean;
  memberFullName: string;
  policy: MemberReactivationPolicyEvaluation;
  activeReactivation?: ActiveMemberReactivationSummary | null;
  isRestoring: boolean;
  isStartingReactivation: boolean;
  onDirectRestore: () => Promise<void>;
  onStartOrientation: () => Promise<void>;
  onStartFullRecruitment: () => void;
  onBypassReactivate: (reason: string) => Promise<void>;
  onViewActiveReactivation?: () => void;
  onCancel: () => void;
}

export function ReactivateMemberDialog({
  isOpen,
  memberFullName,
  policy,
  activeReactivation,
  isRestoring,
  isStartingReactivation,
  onDirectRestore,
  onStartOrientation,
  onStartFullRecruitment,
  onBypassReactivate,
  onViewActiveReactivation,
  onCancel,
}: ReactivateMemberDialogProps) {
  const [showBypassForm, setShowBypassForm] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BypassFormValues>({
    resolver: zodResolver(bypassFormSchema),
    defaultValues: { bypass_reason: '' },
  });

  const isBusy = isRestoring || isStartingReactivation;
  const requiresPolicyStep = policy.tier !== 'direct';

  const handleClose = () => {
    setShowBypassForm(false);
    reset();
    onCancel();
  };

  const handleBypassSubmit = handleSubmit(async (values) => {
    await onBypassReactivate(values.bypass_reason.trim());
    setShowBypassForm(false);
    reset();
  });

  const handleConfirmDirect = async () => {
    await onDirectRestore();
    handleClose();
  };

  const handleConfirmOrientation = async () => {
    await onStartOrientation();
    handleClose();
  };

  const handleConfirmFullRecruitment = () => {
    onStartFullRecruitment();
    handleClose();
  };

  let referenceLabel = 'Inactivity measured from member record';
  if (policy.neverAttended) {
    referenceLabel = 'No recorded Sunday service attendance';
  } else if (policy.referenceDateIso) {
    referenceLabel = `Last attended: ${formatDateOnly(policy.referenceDateIso)}`;
  }

  const renderPrimaryFooterAction = () => {
    if (!requiresPolicyStep) {
      return (
        <Button type="button" variant="default" onClick={handleConfirmDirect} disabled={isBusy}>
          {isRestoring ? 'Restoring...' : 'Restore'}
        </Button>
      );
    }

    if (showBypassForm) {
      return (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setShowBypassForm(false);
              reset();
            }}
            disabled={isBusy}
          >
            Back
          </Button>
          <Button
            type="submit"
            form="bypass-reactivation-form"
            variant="destructive"
            disabled={isBusy}
          >
            {isStartingReactivation ? 'Reactivating...' : 'Bypass & Reactivate Now'}
          </Button>
        </>
      );
    }

    if (activeReactivation && onViewActiveReactivation) {
      return (
        <Button
          type="button"
          variant="default"
          onClick={() => {
            onViewActiveReactivation();
            handleClose();
          }}
          disabled={isBusy}
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span>View in Recruitment Pipeline</span>
        </Button>
      );
    }

    if (policy.tier === 'orientation_only') {
      return (
        <Button
          type="button"
          variant="default"
          onClick={handleConfirmOrientation}
          disabled={isBusy}
        >
          {isStartingReactivation ? 'Starting...' : 'Start Orientation Reactivation'}
        </Button>
      );
    }

    return (
      <Button
        type="button"
        variant="default"
        onClick={handleConfirmFullRecruitment}
        disabled={isBusy}
      >
        Start Full Recruitment Application
      </Button>
    );
  };

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} size="lg">
      <Dialog.Header showCloseButton onClose={handleClose}>
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </div>
          <Dialog.Title>Reactivate Member</Dialog.Title>
        </div>
        <Dialog.Description>
          Review reactivation eligibility for{' '}
          <span className="font-medium text-text">{memberFullName}</span>.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body>
        <div className="space-y-4">
          {!requiresPolicyStep ? (
            <p className="text-sm text-muted">
              Restore <span className="font-medium text-text">&ldquo;{memberFullName}&rdquo;</span>?
              This member has been inactive for{' '}
              <span className="font-medium text-text">
                {policy.sundaysInactive} {policy.sundaysInactive === 1 ? 'Sunday' : 'Sundays'}
              </span>{' '}
              (within the {policy.orientationThreshold}-Sunday threshold) and can be reactivated
              directly.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-subtle p-3.5 text-sm">
                <Badge variant={policy.tier === 'full_recruitment' ? 'destructive' : 'accent'}>
                  {policy.sundaysInactive} Sundays Inactive
                </Badge>
                <span className="text-xs text-muted">{referenceLabel}</span>
              </div>

              {policy.tier === 'orientation_only' ? (
                <AlertBanner
                  variant="warning"
                  title="Orientation Required Before Reactivation"
                  description={`Inactive for more than ${policy.orientationThreshold} Sundays (up to ${policy.fullRecruitmentThreshold} Sundays). Policy requires redoing Step 3 (Orientation) in the Recruitment Pipeline before reactivation.`}
                />
              ) : (
                <AlertBanner
                  variant="error"
                  title="Full Recruitment Required Before Reactivation"
                  description={`Inactive for more than ${policy.fullRecruitmentThreshold} Sundays. Policy requires redoing the full 9-step Recruitment Pipeline (starting with a pre-filled application, Biblical Survey, and DGroup endorsement).`}
                />
              )}

              {activeReactivation && (
                <AlertBanner
                  variant="info"
                  title="Reactivation Already In Progress"
                  description={`An active reactivation record (Step ${activeReactivation.current_step}) already exists in the Recruitment Pipeline for this member.`}
                />
              )}

              {showBypassForm ? (
                <form
                  id="bypass-reactivation-form"
                  onSubmit={handleBypassSubmit}
                  className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
                >
                  <div className="flex items-start gap-2">
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-medium text-text">
                        Bypass Policy &amp; Reactivate Directly
                      </p>
                      <p className="text-xs text-muted">
                        This immediately restores the member without completing the required
                        recruitment steps. The reason will be logged in Member Notes and the Admin
                        Audit Log.
                      </p>
                    </div>
                  </div>
                  <FormTextareaField
                    id="bypass-reason"
                    label="Bypass Reason"
                    placeholder="Explain why the reactivation requirement is being waived (e.g., approved ministry transfer, pastoral clearance, attendance tracking error)..."
                    rows={3}
                    textareaClassName="resize-none"
                    required
                    registration={register('bypass_reason')}
                    error={errors.bypass_reason?.message}
                  />
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface p-3.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <div className="text-xs text-muted">
                      <span className="font-medium text-text">Need an exception?</span> Admins can
                      bypass this rule and reactivate the member immediately with a logged reason.
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setShowBypassForm(true)}
                    disabled={isBusy}
                    className="shrink-0"
                  >
                    Bypass Rule
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={handleClose} disabled={isBusy}>
          Cancel
        </Button>

        {renderPrimaryFooterAction()}
      </Dialog.Footer>
    </Dialog>
  );
}
