import { CheckCircle2, Lock } from 'lucide-react';

import { Badge, Button, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import {
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentStepNumber,
} from '@/lib/domain/recruitment';

function getStepTabClass(
  isStepSelected: boolean,
  isStepCurrent: boolean,
  isStepCompleted: boolean,
): string {
  if (isStepSelected) return 'border-primary bg-primary text-white font-bold shadow-xs';
  if (isStepCurrent) return 'border-primary bg-surface text-primary font-semibold';
  if (isStepCompleted) return 'border-transparent text-muted hover:text-text hover:bg-muted/10';
  return 'border-transparent text-muted/60 opacity-60';
}

function renderStepIcon(
  stepNumber: number,
  isStepCompleted: boolean,
  isStepLocked: boolean,
  isStepSelected: boolean,
) {
  if (isStepCompleted) {
    return (
      <CheckCircle2
        className={`h-4 w-4 shrink-0 ${isStepSelected ? 'text-white' : 'text-primary'}`}
      />
    );
  }
  if (isStepLocked) {
    return <Lock className="h-3.5 w-3.5 shrink-0 text-muted/70" />;
  }
  return (
    <span
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
        isStepSelected ? 'bg-white text-primary' : 'bg-primary text-white'
      }`}
    >
      {stepNumber}
    </span>
  );
}

function getStepBadge(
  isCompletedStep: boolean,
  isActionableStep: boolean,
  isCurrentActiveStep: boolean,
) {
  if (isCompletedStep) return { variant: 'default' as const, label: 'Completed' };
  if (isActionableStep) {
    return {
      variant: 'accent' as const,
      label: isCurrentActiveStep ? 'In Progress' : 'Parallel Session',
    };
  }
  return { variant: 'secondary' as const, label: 'Locked' };
}

interface PipelineStepperNavProps {
  application: RecruitmentApplication;
  selectedStep: RecruitmentStepNumber;
  isAllowedParallelStep: boolean;
  isStep3CompletedInParallel?: boolean;
  hideStepperTabs?: boolean;
  onSelectStep: (stepNum: RecruitmentStepNumber) => void;
}

export function PipelineStepperNav({
  application,
  selectedStep,
  isAllowedParallelStep,
  isStep3CompletedInParallel = false,
  hideStepperTabs = false,
  onSelectStep,
}: PipelineStepperNavProps) {
  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === selectedStep);

  return (
    <>
      {!hideStepperTabs && (
        <Tabs
          value={String(selectedStep)}
          onValueChange={(val) => onSelectStep(Number(val) as RecruitmentStepNumber)}
        >
          <TabsList containerClassName="justify-start" className="w-full">
            {RECRUITMENT_STEPS.map((s) => {
              const isStepCurrent = application.current_step === s.stepNumber;
              const isStepCompleted =
                application.current_step > s.stepNumber ||
                application.status === 'deployed' ||
                (s.stepNumber === 3 && isStep3CompletedInParallel);
              const isStepSelected = selectedStep === s.stepNumber;
              const isAllowedParallel = application.current_step === 2 && s.stepNumber === 3;
              const isStepLocked = !isStepCompleted && !isStepCurrent && !isAllowedParallel;

              return (
                <TabsTrigger
                  key={s.stepNumber}
                  value={String(s.stepNumber)}
                  className={`px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm gap-2 rounded-full whitespace-nowrap transition-all border-2 ${getStepTabClass(
                    isStepSelected,
                    isStepCurrent,
                    isStepCompleted,
                  )}`}
                >
                  {renderStepIcon(s.stepNumber, isStepCompleted, isStepLocked, isStepSelected)}
                  <span>{s.shortLabel}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      )}

      {isAllowedParallelStep && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-xl border border-border bg-surface p-3 text-xs text-text">
          <div>
            <strong>Parallel Stage: Step 3 ({stepMeta?.title ?? 'Orientation'})</strong>
            <p className="text-muted text-[11px]">
              Orientation can be scheduled in parallel while completing the Step 2 interview.
            </p>
          </div>
          <Button
            type="button"
            size="xs"
            variant="primaryOutline"
            className="w-full sm:w-auto shrink-0"
            onClick={() => onSelectStep(application.current_step)}
          >
            Back to Active Step ({application.current_step})
          </Button>
        </div>
      )}
    </>
  );
}

interface PipelineStepHeaderProps {
  selectedStep: RecruitmentStepNumber;
  isCurrentActiveStep: boolean;
  isCompletedStep: boolean;
  isActionableStep: boolean;
  isFutureStep: boolean;
}

export function PipelineStepHeader({
  selectedStep,
  isCurrentActiveStep,
  isCompletedStep,
  isActionableStep,
  isFutureStep,
}: PipelineStepHeaderProps) {
  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === selectedStep);
  const badge = getStepBadge(isCompletedStep, isActionableStep, isCurrentActiveStep);

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isCurrentActiveStep ? 'default' : 'secondary'}>
            {isCurrentActiveStep ? `Active Step ${selectedStep}` : `Step ${selectedStep}`}
          </Badge>
          <h3 className="font-heading text-base font-bold text-text truncate flex items-center gap-1.5">
            {stepMeta?.title}
            {isFutureStep && <Lock className="h-3.5 w-3.5 text-muted shrink-0" />}
          </h3>
        </div>
        <p className="mt-1 text-xs text-muted">{stepMeta?.description}</p>
      </div>

      <Badge variant={badge.variant}>{badge.label}</Badge>
    </div>
  );
}
