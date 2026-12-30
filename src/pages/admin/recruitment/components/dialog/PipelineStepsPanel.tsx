import { useMemo, useState } from 'react';

import { MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui';
import { toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useDeployRecruitmentApplicantMutation,
  useUpdateRecruitmentStageMutation,
} from '@/hooks/domain/recruitment';
import {
  type ApplicantCommitments,
  type EvaluationTemplatesMap,
  type InterviewTemplateConfig,
  type RecruiterNote,
  type RecruitmentApplication,
  type RecruitmentApplicationDetail,
  type RecruitmentEvaluationSheet,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
  type RecruitmentRole,
  type RecruitmentStepNumber,
} from '@/lib/domain/recruitment';
import { localDateTimeToUTC8ISO } from '@/lib/infrastructure';

import {
  type PendingCompleteOptions,
  type PendingScheduleAction,
  PipelineConfirmDialogs,
} from './PipelineConfirmDialogs';
import { PipelineStepHeader, PipelineStepperNav } from './PipelineStepperNav';
import { RecruitmentFollowUpDraftDialog } from './RecruitmentFollowUpDraftDialog';
import type { ScheduleConfirmPayload } from './ScheduleSessionConfirmDialog';
import { isStep3CompletedInParallel as checkStep3CompletedInParallel } from './pipelineStepUtils';
import {
  Step1SurveyReviewPanel,
  Step7VmtRegistrationPanel,
  Step8RfidCommitmentsPanel,
  Step9DeploymentPanel,
  StepCoachingSessionPanel,
} from './steps';

const ACTION_SUCCESS_TOAST_MAP: Record<string, string> = {
  repeat_step: 'Scheduled another session',
  return_to_observation: 'Returned candidate to Observation for another session',
  return_to_interview: 'Returned candidate to Interview (Step 2) for another session',
};

const ACTION_KIND_MAP: Record<
  string,
  'repeat_step' | 'return_to_interview' | 'return_to_observation'
> = {
  repeat_step: 'repeat_step',
  return_to_interview: 'return_to_interview',
  return_to_observation: 'return_to_observation',
};

interface PipelineStepsPanelProps {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
  stepNotes?: RecruiterNote[];
  interviewSheets?: RecruitmentInterviewSheet[];
  interviewTemplate?: InterviewTemplateConfig | null;
  onOpenInterviewTab?: () => void;
  evaluationSheets?: RecruitmentEvaluationSheet[];
  evaluationTemplates?: EvaluationTemplatesMap | null;
  onOpenEvaluationTab?: () => void;
  selectedStep?: RecruitmentStepNumber;
  onSelectStep?: (step: RecruitmentStepNumber) => void;
  hideStepperNav?: boolean;
}

export function PipelineStepsPanel({
  application,
  transactions,
  endorsement,
  stepNotes = [],
  interviewSheets = [],
  interviewTemplate,
  onOpenInterviewTab,
  evaluationSheets = [],
  evaluationTemplates,
  onOpenEvaluationTab,
  selectedStep: controlledSelectedStep,
  onSelectStep: onControlledSelectStep,
  hideStepperNav = false,
}: PipelineStepsPanelProps) {
  const [internalSelectedStep, setInternalSelectedStep] = useState<RecruitmentStepNumber>(
    application.current_step,
  );
  const selectedStep = controlledSelectedStep ?? internalSelectedStep;
  const navigate = useNavigate();
  const { can } = useAdminAuthQuery();

  const updateStageMutation = useUpdateRecruitmentStageMutation();
  const deployMutation = useDeployRecruitmentApplicantMutation();

  const [pendingScheduleAction, setPendingScheduleAction] = useState<PendingScheduleAction | null>(
    null,
  );
  const [pendingCompleteOptions, setPendingCompleteOptions] =
    useState<PendingCompleteOptions | null>(null);
  const [isPendingDeployConfirm, setIsPendingDeployConfirm] = useState(false);
  const [isCancelScheduleOpen, setIsCancelScheduleOpen] = useState(false);
  const [isFollowUpDraftOpen, setIsFollowUpDraftOpen] = useState(false);

  const isStep3CompletedInParallel = checkStep3CompletedInParallel(application, transactions);

  const isCurrentActiveStep = application.current_step === selectedStep;
  const isCompletedStep =
    application.current_step > selectedStep ||
    application.status === 'deployed' ||
    (selectedStep === 3 && isStep3CompletedInParallel);
  const isAllowedParallelStep =
    application.current_step === 2 && selectedStep === 3 && !isStep3CompletedInParallel;
  const isActionableStep =
    application.status !== 'deployed' && (isCurrentActiveStep || isAllowedParallelStep);
  const isFutureStep = !isCompletedStep && !isActionableStep;

  const canManageRecruitment = can('canManageRecruitment');
  const isDGroupEndorsed =
    endorsement?.status === 'approved' ||
    Boolean(application.dgroup_approval_id && endorsement?.attestation_answers);

  const canDeploy = isActionableStep && selectedStep === 9 && can('canDeployRecruitment');

  const handleStepSelect = (stepNum: RecruitmentStepNumber) => {
    if (onControlledSelectStep) {
      onControlledSelectStep(stepNum);
    } else {
      setInternalSelectedStep(stepNum);
    }
    setPendingScheduleAction(null);
    setPendingCompleteOptions(null);
    setIsPendingDeployConfirm(false);
  };

  const handleExecuteUpdateStage = (
    status: 'scheduled' | 'completed' | 'in_progress',
    action:
      | 'update_stage'
      | 'repeat_step'
      | 'return_to_observation'
      | 'return_to_interview' = 'update_stage',
    overrides?: {
      scheduledAt?: string;
      reviewerId?: string;
      reviewerName?: string;
      confirmedRole?: string;
      ccfVmtId?: string;
      ccfVmtDate?: string;
      rfidTag?: string;
      serviceCommitments?: ApplicantCommitments;
      notes?: string;
    },
  ) => {
    const rawScheduledAt = overrides?.scheduledAt;
    const isoScheduledAt = rawScheduledAt?.trim() ? localDateTimeToUTC8ISO(rawScheduledAt) : null;

    let effectiveConfirmedRole: RecruitmentRole | undefined;
    if (selectedStep === 2) {
      effectiveConfirmedRole = (overrides?.confirmedRole ||
        application.confirmed_role ||
        application.desired_role) as RecruitmentRole;
    } else if (!application.confirmed_role && overrides?.confirmedRole) {
      effectiveConfirmedRole = overrides.confirmedRole as RecruitmentRole;
    }

    updateStageMutation.mutate(
      {
        action,
        application_id: application.id,
        step_number: selectedStep,
        status,
        scheduled_at: isoScheduledAt,
        assigned_reviewer_id: overrides?.reviewerId || null,
        assigned_reviewer_name: overrides?.reviewerName || null,
        confirmed_role: effectiveConfirmedRole,
        ccf_vmt_id: overrides?.ccfVmtId?.trim() || null,
        ccf_vmt_date: overrides?.ccfVmtDate || null,
        assigned_rfid_member_id: overrides?.rfidTag?.trim() || null,
        service_commitments: selectedStep === 8 ? overrides?.serviceCommitments : undefined,
        notes: overrides?.notes?.trim() || null,
      },
      {
        onSuccess: (data) => {
          setPendingScheduleAction(null);
          setPendingCompleteOptions(null);
          setIsPendingDeployConfirm(false);
          if (data?.current_step) {
            handleStepSelect(data.current_step as RecruitmentStepNumber);
          }
          const toastSuccessMessage =
            action === 'repeat_step'
              ? `Scheduled another session for Step ${selectedStep}`
              : (ACTION_SUCCESS_TOAST_MAP[action] ?? `Step ${selectedStep} updated successfully`);
          toast.success(toastSuccessMessage);
        },
        onError: (err) => {
          toast.error(err.message || 'Failed to update stage');
        },
      },
    );
  };

  const handleConfirmSchedule = (payload: ScheduleConfirmPayload) => {
    if (!pendingScheduleAction) return;
    handleExecuteUpdateStage(pendingScheduleAction.status, pendingScheduleAction.action, {
      scheduledAt: payload.scheduledAt,
      reviewerId: payload.reviewerId,
      reviewerName: payload.reviewerName,
    });
  };

  const handleConfirmComplete = (completionComment?: string) => {
    handleExecuteUpdateStage('completed', 'update_stage', {
      ...pendingCompleteOptions,
      notes: completionComment?.trim() || undefined,
    });
  };

  const handleConfirmCancelSchedule = (reason: string) => {
    updateStageMutation.mutate(
      {
        action: 'cancel_schedule',
        application_id: application.id,
        step_number: selectedStep,
        notes: reason.trim(),
      },
      {
        onSuccess: () => {
          setIsCancelScheduleOpen(false);
          toast.success(`Scheduled session for Step ${selectedStep} cancelled.`);
        },
        onError: (err) => {
          toast.error(err.message || 'Failed to cancel schedule');
        },
      },
    );
  };

  const handleDeploy = () => {
    deployMutation.mutate(application.id, {
      onSuccess: (data) => {
        setIsPendingDeployConfirm(false);
        toast.success(`Successfully deployed ${application.full_name} to Welcome Center!`);
        if (data?.user_id) {
          navigate(toRoute('adminMemberDetail', { id: data.user_id }));
        } else {
          navigate(toRoute('adminMembers'));
        }
      },
      onError: (err) => {
        toast.error(err.message || 'Failed to deploy volunteer');
      },
    });
  };

  const stepTransactions = useMemo(() => {
    return (
      transactions
        .filter((t) => t.step_number === selectedStep)
        // ⚡ Bolt: Performance Improvement
        // Use native string comparison for ISO-8601 dates instead of Date.parse
        // to avoid significant overhead in the sorting loop.
        .sort((a, b) => {
          if (a.created_at > b.created_at) return -1;
          if (a.created_at < b.created_at) return 1;
          return 0;
        })
    );
  }, [transactions, selectedStep]);

  const latestStepTransaction = stepTransactions[0];
  const currentStepNotes = useMemo(() => {
    return (stepNotes ?? []).filter((n) => n.step_number === selectedStep);
  }, [stepNotes, selectedStep]);

  return (
    <div className="space-y-4">
      <PipelineStepperNav
        application={application}
        selectedStep={selectedStep}
        isAllowedParallelStep={isAllowedParallelStep}
        isStep3CompletedInParallel={isStep3CompletedInParallel}
        hideStepperTabs={hideStepperNav}
        onSelectStep={handleStepSelect}
      />

      <div className="space-y-4 px-0.5 pt-1 pb-1">
        <PipelineStepHeader
          selectedStep={selectedStep}
          isCurrentActiveStep={isCurrentActiveStep}
          isCompletedStep={isCompletedStep}
          isActionableStep={isActionableStep}
          isFutureStep={isFutureStep}
        />

        {canManageRecruitment &&
          isActionableStep &&
          application.status === 'active' &&
          selectedStep >= 2 &&
          selectedStep <= 8 && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setIsFollowUpDraftOpen(true)}
                className="gap-1.5"
              >
                <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Draft Follow-Up</span>
              </Button>
            </div>
          )}

        {selectedStep === 1 && (
          <Step1SurveyReviewPanel application={application} endorsement={endorsement} />
        )}

        {selectedStep >= 2 && selectedStep <= 6 && (
          <StepCoachingSessionPanel
            key={selectedStep}
            stepNumber={selectedStep}
            application={application}
            transactions={transactions}
            stepNotes={stepNotes}
            interviewSheets={interviewSheets}
            interviewTemplate={interviewTemplate}
            onOpenInterviewTab={onOpenInterviewTab}
            evaluationSheets={evaluationSheets}
            evaluationTemplates={evaluationTemplates}
            onOpenEvaluationTab={onOpenEvaluationTab}
            isCompletedStep={isCompletedStep}
            isFutureStep={isFutureStep}
            canManage={canManageRecruitment}
            isDGroupEndorsed={isDGroupEndorsed}
            isPending={updateStageMutation.isPending}
            onJumpToActive={() => handleStepSelect(application.current_step)}
            onRequestSchedule={({
              scheduledAt,
              reviewerId,
              reviewerName,
              selectedReviewerUser,
              actionKind,
            }) => {
              const action = ACTION_KIND_MAP[actionKind] ?? 'update_stage';
              setPendingScheduleAction({
                status: 'scheduled',
                action,
                actionKind,
                scheduledAt,
                reviewerId,
                reviewerName,
                selectedReviewerUser,
              });
            }}
            onRequestComplete={({
              confirmedRole,
              scheduledAt,
              reviewerId,
              reviewerName,
              selectedReviewerUser,
            }) => {
              setPendingCompleteOptions({
                confirmedRole,
                scheduledAt,
                reviewerId,
                reviewerName,
                selectedReviewerUser,
              });
            }}
            onRequestCancelSchedule={() => setIsCancelScheduleOpen(true)}
          />
        )}

        {selectedStep === 7 && (
          <Step7VmtRegistrationPanel
            key={7}
            application={application}
            isCompletedStep={isCompletedStep}
            isFutureStep={isFutureStep}
            isDGroupEndorsed={isDGroupEndorsed}
            canManage={canManageRecruitment}
            isPending={updateStageMutation.isPending}
            onJumpToActive={() => handleStepSelect(application.current_step)}
            onRequestComplete={({ ccfVmtId, ccfVmtDate }) => {
              setPendingCompleteOptions({ ccfVmtId, ccfVmtDate });
            }}
          />
        )}

        {selectedStep === 8 && (
          <Step8RfidCommitmentsPanel
            key={8}
            application={application}
            isCompletedStep={isCompletedStep}
            isFutureStep={isFutureStep}
            canManage={canManageRecruitment}
            isPending={updateStageMutation.isPending}
            onJumpToActive={() => handleStepSelect(application.current_step)}
            onRequestComplete={({ rfidTag, serviceCommitments }) => {
              setPendingCompleteOptions({ rfidTag, serviceCommitments });
            }}
          />
        )}

        {selectedStep === 9 && (
          <Step9DeploymentPanel
            key={9}
            application={application}
            confirmedRole={application.confirmed_role || application.desired_role}
            isFutureStep={isFutureStep}
            canDeploy={canDeploy}
            isPendingDeploy={deployMutation.isPending}
            onJumpToActive={() => handleStepSelect(application.current_step)}
            onRequestDeploy={() => setIsPendingDeployConfirm(true)}
          />
        )}
      </div>

      <PipelineConfirmDialogs
        application={application}
        selectedStep={selectedStep}
        isStep3CompletedInParallel={isStep3CompletedInParallel}
        latestStepTransaction={latestStepTransaction}
        latestInterviewSheet={interviewSheets[0]}
        latestEvaluationSheet={evaluationSheets[0]}
        evaluationTemplates={evaluationTemplates}
        currentStepNotes={currentStepNotes}
        pendingScheduleAction={pendingScheduleAction}
        pendingCompleteOptions={pendingCompleteOptions}
        isPendingDeployConfirm={isPendingDeployConfirm}
        isCancelScheduleOpen={isCancelScheduleOpen}
        isUpdateStagePending={updateStageMutation.isPending}
        isDeployPending={deployMutation.isPending}
        onCloseSchedule={() => setPendingScheduleAction(null)}
        onConfirmSchedule={handleConfirmSchedule}
        onCloseComplete={() => setPendingCompleteOptions(null)}
        onConfirmComplete={handleConfirmComplete}
        onCloseDeploy={() => setIsPendingDeployConfirm(false)}
        onConfirmDeploy={handleDeploy}
        onCloseCancelSchedule={() => setIsCancelScheduleOpen(false)}
        onConfirmCancelSchedule={handleConfirmCancelSchedule}
      />

      {isFollowUpDraftOpen && (
        <RecruitmentFollowUpDraftDialog
          isOpen={isFollowUpDraftOpen}
          onClose={() => setIsFollowUpDraftOpen(false)}
          applicationId={application.id}
          mode="applicant_nudge"
          stepNumber={selectedStep}
          recipientName={application.nickname || application.first_name || application.full_name}
          applicantName={application.nickname || application.first_name || application.full_name}
          recipientPhone={application.phone}
          recipientEmail={application.email}
        />
      )}
    </div>
  );
}
