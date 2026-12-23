import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  type ActiveMemberReactivationSummary,
  DEFAULT_REACTIVATION_RULES,
  type MemberReactivationPolicyEvaluation,
} from '@/lib/domain/recruitment';

import { ReactivateMemberDialog } from './ReactivateMemberDialog';

type MemberLifecycleActionsProps = {
  isDeletedMember: boolean;
  memberFullName: string;
  isDeleting: boolean;
  isRestoring: boolean;
  isStartingReactivation?: boolean;
  reactivationPolicy?: MemberReactivationPolicyEvaluation;
  activeReactivation?: ActiveMemberReactivationSummary | null;
  onDeleteMember: () => Promise<void>;
  onRestoreMember: () => Promise<void>;
  onStartOrientationReactivation?: () => Promise<void>;
  onStartFullRecruitmentReactivation?: () => void;
  onBypassReactivateMember?: (reason: string) => Promise<void>;
  onViewActiveReactivation?: () => void;
};

const FALLBACK_DIRECT_POLICY: MemberReactivationPolicyEvaluation = {
  sundaysInactive: 0,
  neverAttended: false,
  referenceDateIso: null,
  tier: 'direct',
  orientationThreshold: DEFAULT_REACTIVATION_RULES.orientation_sundays_threshold,
  fullRecruitmentThreshold: DEFAULT_REACTIVATION_RULES.full_recruitment_sundays_threshold,
};

/**
 * Renders delete/restore actions and owns the confirm dialog open/close state.
 * Parent component provides the actual mutation handlers.
 */
export function MemberLifecycleActions({
  isDeletedMember,
  memberFullName,
  isDeleting,
  isRestoring,
  isStartingReactivation = false,
  reactivationPolicy = FALLBACK_DIRECT_POLICY,
  activeReactivation = null,
  onDeleteMember,
  onRestoreMember,
  onStartOrientationReactivation,
  onStartFullRecruitmentReactivation,
  onBypassReactivateMember,
  onViewActiveReactivation,
}: MemberLifecycleActionsProps) {
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false);

  async function handleConfirmDelete() {
    await onDeleteMember();
    setIsDeleteConfirmOpen(false);
  }

  const usePolicyDialog =
    Boolean(onStartOrientationReactivation) ||
    Boolean(onStartFullRecruitmentReactivation) ||
    Boolean(onBypassReactivateMember);

  return (
    <>
      {isDeletedMember ? (
        <Button
          type="button"
          variant="default"
          onClick={() => setIsRestoreConfirmOpen(true)}
          disabled={isRestoring || isStartingReactivation}
        >
          {reactivationPolicy.tier === 'direct' ? 'Restore Member' : 'Reactivate Member'}
        </Button>
      ) : (
        <Button
          type="button"
          variant="destructive"
          onClick={() => setIsDeleteConfirmOpen(true)}
          disabled={isDeleting}
        >
          Delete Member
        </Button>
      )}

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        title="Delete Member"
        description={
          <>
            Are you sure you want to delete <span className="font-medium">"{memberFullName}"</span>?
            This performs a soft delete and removes this member from registration lookup.
          </>
        }
        confirmLabel="Delete"
        confirmLoadingLabel="Deleting..."
        confirmVariant="destructive"
        isPending={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteConfirmOpen(false)}
      />

      {usePolicyDialog ? (
        <ReactivateMemberDialog
          isOpen={isRestoreConfirmOpen}
          memberFullName={memberFullName}
          policy={reactivationPolicy}
          activeReactivation={activeReactivation}
          isRestoring={isRestoring}
          isStartingReactivation={isStartingReactivation}
          onDirectRestore={onRestoreMember}
          onStartOrientation={onStartOrientationReactivation ?? onRestoreMember}
          onStartFullRecruitment={onStartFullRecruitmentReactivation ?? (() => undefined)}
          onBypassReactivate={onBypassReactivateMember ?? (async () => onRestoreMember())}
          onViewActiveReactivation={onViewActiveReactivation}
          onCancel={() => setIsRestoreConfirmOpen(false)}
        />
      ) : (
        <ConfirmDialog
          isOpen={isRestoreConfirmOpen}
          title="Restore Member"
          description={
            <>
              Restore <span className="font-medium">"{memberFullName}"</span>? This will make the
              member available again in registration lookup.
            </>
          }
          confirmLabel="Restore"
          confirmLoadingLabel="Restoring..."
          confirmVariant="default"
          isPending={isRestoring}
          onConfirm={async () => {
            await onRestoreMember();
            setIsRestoreConfirmOpen(false);
          }}
          onCancel={() => setIsRestoreConfirmOpen(false)}
        />
      )}
    </>
  );
}
