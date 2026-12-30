import {
  type ApplicantCommitments,
  type EvaluationTemplatesMap,
  RECRUITMENT_STEPS,
  type RecruiterNote,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
  type RecruitmentStepNumber,
  type ReviewerUserItem,
  formatDualRoleWithPrayerCoach,
  getEvaluationTemplateForRole,
  getNextStepForRole,
} from '@/lib/domain/recruitment';

import { CancelScheduleConfirmDialog } from './CancelScheduleConfirmDialog';
import { CompleteStepConfirmDialog } from './CompleteStepConfirmDialog';
import {
  type ScheduleActionKind,
  type ScheduleConfirmPayload,
  ScheduleSessionConfirmDialog,
} from './ScheduleSessionConfirmDialog';

export interface PendingScheduleAction {
  status: 'scheduled';
  action: 'update_stage' | 'repeat_step' | 'return_to_observation' | 'return_to_interview';
  actionKind: ScheduleActionKind;
  scheduledAt: string;
  reviewerId: string;
  reviewerName: string;
  selectedReviewerUser: ReviewerUserItem | null;
}

export interface PendingCompleteOptions {
  confirmedRole?: string;
  scheduledAt?: string;
  reviewerId?: string;
  reviewerName?: string;
  selectedReviewerUser?: ReviewerUserItem | null;
  ccfVmtId?: string;
  ccfVmtDate?: string;
  rfidTag?: string;
  serviceCommitments?: ApplicantCommitments;
}

function resolveDialogReviewer(
  selectedReviewerUser?: ReviewerUserItem | null,
  reviewerName?: string | null,
  reviewerId?: string | null,
) {
  if (selectedReviewerUser) {
    return {
      id: selectedReviewerUser.id,
      name: selectedReviewerUser.name,
      role: selectedReviewerUser.role,
      avatarObjectKey: selectedReviewerUser.avatar_object_key,
    };
  }
  if (reviewerName) {
    return {
      id: reviewerId || '',
      name: reviewerName,
    };
  }
  return null;
}

interface PipelineConfirmDialogsProps {
  application: RecruitmentApplication;
  selectedStep: RecruitmentStepNumber;
  isStep3CompletedInParallel?: boolean;
  latestStepTransaction: RecruitmentPipelineTransaction | undefined;
  latestInterviewSheet?: RecruitmentInterviewSheet;
  latestEvaluationSheet?: RecruitmentEvaluationSheet;
  evaluationTemplates?: EvaluationTemplatesMap | null;
  currentStepNotes: RecruiterNote[];
  pendingScheduleAction: PendingScheduleAction | null;
  pendingCompleteOptions: PendingCompleteOptions | null;
  isPendingDeployConfirm: boolean;
  isCancelScheduleOpen: boolean;
  isUpdateStagePending: boolean;
  isDeployPending: boolean;
  onCloseSchedule: () => void;
  onConfirmSchedule: (payload: ScheduleConfirmPayload) => void;
  onCloseComplete: () => void;
  onConfirmComplete: (completionComment?: string) => void;
  onCloseDeploy: () => void;
  onConfirmDeploy: () => void;
  onCloseCancelSchedule: () => void;
  onConfirmCancelSchedule: (reason: string) => void;
}

export function PipelineConfirmDialogs({
  application,
  selectedStep,
  isStep3CompletedInParallel = false,
  latestStepTransaction,
  latestInterviewSheet,
  latestEvaluationSheet,
  evaluationTemplates,
  currentStepNotes,
  pendingScheduleAction,
  pendingCompleteOptions,
  isPendingDeployConfirm,
  isCancelScheduleOpen,
  isUpdateStagePending,
  isDeployPending,
  onCloseSchedule,
  onConfirmSchedule,
  onCloseComplete,
  onConfirmComplete,
  onCloseDeploy,
  onConfirmDeploy,
  onCloseCancelSchedule,
  onConfirmCancelSchedule,
}: PipelineConfirmDialogsProps) {
  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === selectedStep);
  const effectiveRole =
    pendingCompleteOptions?.confirmedRole || application.confirmed_role || application.desired_role;
  const computedNextStepNumber = getNextStepForRole(
    selectedStep,
    effectiveRole,
    application.current_step,
    isStep3CompletedInParallel,
    application.application_type,
    application.source_member_role,
  );
  const nextStepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === computedNextStepNumber);
  const applicantSummary = {
    name: `${application.full_name}${application.nickname ? ` (${application.nickname})` : ''}`,
    email: application.email,
    phone: application.phone || undefined,
    avatarObjectKey: application.avatar_object_key,
  };
  const latestNoteContent = currentStepNotes[currentStepNotes.length - 1]?.content;

  return (
    <>
      {pendingScheduleAction && (
        <ScheduleSessionConfirmDialog
          isOpen={Boolean(pendingScheduleAction)}
          onClose={onCloseSchedule}
          onConfirm={onConfirmSchedule}
          isPending={isUpdateStagePending}
          applicant={applicantSummary}
          stepNumber={selectedStep}
          stepTitle={stepMeta?.title ?? `Step ${selectedStep}`}
          actionKind={pendingScheduleAction.actionKind}
          scheduledAt={pendingScheduleAction.scheduledAt}
          reviewer={resolveDialogReviewer(
            pendingScheduleAction.selectedReviewerUser,
            pendingScheduleAction.reviewerName,
            pendingScheduleAction.reviewerId,
          )}
          assignedRole={selectedStep === 2 ? application.confirmed_role : undefined}
          recruitmentNotes={latestNoteContent}
        />
      )}

      {pendingCompleteOptions && (
        <CompleteStepConfirmDialog
          isOpen={Boolean(pendingCompleteOptions)}
          onClose={onCloseComplete}
          onConfirm={onConfirmComplete}
          isPending={isUpdateStagePending}
          applicationId={application.id}
          applicant={applicantSummary}
          stepNumber={selectedStep}
          currentStepTitle={stepMeta?.title ?? `Step ${selectedStep}`}
          nextStepTitle={nextStepMeta?.title}
          completedAt={
            pendingCompleteOptions.scheduledAt || latestStepTransaction?.scheduled_at || undefined
          }
          reviewer={resolveDialogReviewer(
            pendingCompleteOptions.selectedReviewerUser,
            pendingCompleteOptions.reviewerName,
            pendingCompleteOptions.reviewerId,
          )}
          assignedRole={
            selectedStep === 2
              ? pendingCompleteOptions.confirmedRole ||
                application.confirmed_role ||
                application.desired_role
              : undefined
          }
          latestInterviewSheet={selectedStep === 2 ? latestInterviewSheet : undefined}
          latestEvaluationSheet={selectedStep === 5 ? latestEvaluationSheet : undefined}
          hasEvaluationTemplateForRole={
            selectedStep === 5
              ? Boolean(
                  getEvaluationTemplateForRole(
                    application.confirmed_role || application.desired_role,
                    evaluationTemplates,
                  ),
                )
              : false
          }
          recruitmentNotes={latestNoteContent}
          ccfVmtId={pendingCompleteOptions.ccfVmtId || application.ccf_vmt_id}
          ccfVmtDate={pendingCompleteOptions.ccfVmtDate || application.ccf_vmt_date}
          rfidTag={pendingCompleteOptions.rfidTag || application.assigned_rfid_member_id}
          serviceCommitments={pendingCompleteOptions.serviceCommitments}
        />
      )}

      {isPendingDeployConfirm && (
        <CompleteStepConfirmDialog
          isOpen={isPendingDeployConfirm}
          onClose={onCloseDeploy}
          onConfirm={onConfirmDeploy}
          isPending={isDeployPending}
          isDeployAction
          applicant={applicantSummary}
          stepNumber={9}
          currentStepTitle="Final Deployment"
          assignedRole={
            application.application_type === 'role_upgrade'
              ? formatDualRoleWithPrayerCoach(application.source_member_role)
              : application.confirmed_role || application.desired_role
          }
          rfidTag={application.assigned_rfid_member_id}
          serviceCommitments={application.service_commitments}
        />
      )}

      {isCancelScheduleOpen && (
        <CancelScheduleConfirmDialog
          isOpen={isCancelScheduleOpen}
          onClose={onCloseCancelSchedule}
          onConfirm={onConfirmCancelSchedule}
          isPending={isUpdateStagePending}
          applicant={applicantSummary}
          stepNumber={selectedStep}
          stepTitle={stepMeta?.title ?? `Step ${selectedStep}`}
          scheduledAt={latestStepTransaction?.scheduled_at}
          reviewerName={latestStepTransaction?.assigned_reviewer_name}
        />
      )}
    </>
  );
}
