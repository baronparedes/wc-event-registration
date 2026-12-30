import type { ReactNode } from 'react';

import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  History,
  Lock,
  MinusCircle,
  User,
  UserCheck,
} from 'lucide-react';

import {
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentApplicationDetail,
  type RecruitmentStepNumber,
  doesRoleUseEvaluationForm,
  isStepSkippedForRole,
} from '@/lib/domain/recruitment';

export type RecruitmentDialogRecordTab =
  | 'interview'
  | 'evaluation'
  | 'survey'
  | 'endorsement'
  | 'profile'
  | 'history';

export type RecruitmentDialogView = 'pipeline' | RecruitmentDialogRecordTab;

interface RecruitmentDialogSidebarProps {
  application: RecruitmentApplication;
  activeView: RecruitmentDialogView;
  selectedStep: RecruitmentStepNumber;
  isStep3CompletedInParallel: boolean;
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'];
  transactionCount: number;
  onSelectStep: (step: RecruitmentStepNumber) => void;
  onSelectRecord: (tab: RecruitmentDialogRecordTab) => void;
  className?: string;
}

interface RecordNavItem {
  value: RecruitmentDialogRecordTab;
  label: string;
  icon: ReactNode;
  badge?: ReactNode;
}

function getStepButtonClass(isSelected: boolean, isStepLocked: boolean): string {
  if (isSelected) {
    return 'bg-primary/10 font-semibold text-primary ring-1 ring-primary/25';
  }
  if (isStepLocked) {
    return 'text-muted/70 hover:bg-surface-hover hover:text-text';
  }
  return 'text-text hover:bg-surface-hover';
}

function renderStepStatusPill(
  isStepCurrent: boolean,
  isAllowedParallel: boolean,
  isStepSkipped: boolean,
  isStepCompleted: boolean,
): ReactNode {
  if (isStepCurrent) {
    return (
      <span
        aria-hidden="true"
        className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary"
      >
        Current
      </span>
    );
  }
  if (isAllowedParallel) {
    return (
      <span
        aria-hidden="true"
        className="shrink-0 rounded-full bg-accent/25 px-2 py-0.5 text-[10px] font-semibold text-text"
      >
        Parallel
      </span>
    );
  }
  if (isStepSkipped) {
    return (
      <span aria-hidden="true" className="shrink-0 text-[11px] font-medium text-muted">
        Skipped
      </span>
    );
  }
  if (isStepCompleted) {
    return (
      <span aria-hidden="true" className="shrink-0 text-[11px] font-medium text-secondary">
        Done
      </span>
    );
  }
  return null;
}

function renderStepLeadingIcon(
  stepNumber: number,
  isSkipped: boolean,
  isCompleted: boolean,
  isCurrent: boolean,
  isAllowedParallel: boolean,
  isSelected: boolean,
) {
  if (isSkipped) {
    return (
      <MinusCircle
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 ${isSelected ? 'text-primary' : 'text-muted/60'}`}
      />
    );
  }
  if (isCompleted) {
    return (
      <CheckCircle2
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 ${isSelected ? 'text-primary' : 'text-secondary'}`}
      />
    );
  }
  if (isCurrent || isAllowedParallel) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
          isSelected ? 'bg-primary text-white' : 'border border-primary bg-surface text-primary'
        }`}
      >
        {stepNumber}
      </span>
    );
  }
  return (
    <Lock
      aria-hidden="true"
      className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-primary' : 'text-muted/60'}`}
    />
  );
}

function renderEndorsementBadge(
  application: RecruitmentApplication,
  endorsement?: RecruitmentApplicationDetail['dgroup_endorsement'],
): ReactNode {
  const isApproved =
    endorsement?.status === 'approved' ||
    Boolean(application.dgroup_approval_id && endorsement?.attestation_answers);
  const isDeclined = endorsement?.status === 'rejected';

  if (isApproved) {
    return (
      <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
        Endorsed
      </span>
    );
  }
  if (isDeclined) {
    return (
      <span className="shrink-0 rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-semibold text-danger">
        Declined
      </span>
    );
  }
  if (application.status === 'active') {
    return (
      <span className="shrink-0 rounded-full bg-accent/25 px-2 py-0.5 text-[10px] font-semibold text-text">
        Pending
      </span>
    );
  }
  return null;
}

export function RecruitmentDialogSidebar({
  application,
  activeView,
  selectedStep,
  isStep3CompletedInParallel,
  endorsement,
  transactionCount,
  onSelectStep,
  onSelectRecord,
  className = '',
}: RecruitmentDialogSidebarProps) {
  const isDeployed = application.status === 'deployed';
  const progressLabel = isDeployed ? 'Deployed' : `Step ${application.current_step} of 9`;
  const effectiveRole = application.confirmed_role ?? application.desired_role;
  const showEvaluationForm = doesRoleUseEvaluationForm(effectiveRole, application.application_type);

  const recordItems: RecordNavItem[] = [
    ...(application.application_type !== 'reactivation_orientation'
      ? [
          {
            value: 'interview' as const,
            label: 'Interview Form',
            icon: <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
    ...(showEvaluationForm
      ? [
          {
            value: 'evaluation' as const,
            label: 'Evaluation Form',
            icon: <FileCheck2 aria-hidden="true" className="h-4 w-4 shrink-0" />,
          },
        ]
      : []),
    {
      value: 'survey',
      label: 'Biblical Survey',
      icon: <BookOpenCheck aria-hidden="true" className="h-4 w-4 shrink-0" />,
      badge:
        application.survey_total > 0 ? (
          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted ring-1 ring-border">
            {application.survey_score}/{application.survey_total}
          </span>
        ) : undefined,
    },
    {
      value: 'endorsement',
      label: 'DGroup Endorsement',
      icon: <UserCheck aria-hidden="true" className="h-4 w-4 shrink-0" />,
      badge: renderEndorsementBadge(application, endorsement),
    },
    {
      value: 'profile',
      label: 'Applicant Profile',
      icon: <User aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
    {
      value: 'history',
      label: 'Transaction History',
      icon: <History aria-hidden="true" className="h-4 w-4 shrink-0" />,
      badge:
        transactionCount > 0 ? (
          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted ring-1 ring-border">
            {transactionCount}
          </span>
        ) : undefined,
    },
  ];

  return (
    <nav
      aria-label="Recruitment applicant sections"
      role="tablist"
      aria-orientation="vertical"
      className={`flex flex-col gap-5 p-3 ${className}`}
    >
      {/* 9-Step Pipeline */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-2.5 pb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            9-Step Pipeline
          </span>
          <span className="text-[11px] font-medium text-muted">{progressLabel}</span>
        </div>

        <div className="space-y-0.5">
          {RECRUITMENT_STEPS.map((s) => {
            const isStepSkipped = isStepSkippedForRole(
              s.stepNumber,
              effectiveRole,
              application.application_type,
              application.source_member_role,
            );
            const isStepCurrent = !isDeployed && application.current_step === s.stepNumber;
            const isStepCompleted =
              !isStepSkipped &&
              (application.current_step > s.stepNumber ||
                isDeployed ||
                (s.stepNumber === 3 && isStep3CompletedInParallel));
            const isAllowedParallel =
              !isDeployed &&
              application.current_step === 2 &&
              s.stepNumber === 3 &&
              !isStep3CompletedInParallel;
            const isStepLocked =
              !isStepSkipped && !isStepCompleted && !isStepCurrent && !isAllowedParallel;
            const isSelected = activeView === 'pipeline' && selectedStep === s.stepNumber;

            return (
              <button
                key={s.stepNumber}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-current={isStepCurrent ? 'step' : undefined}
                onClick={() => onSelectStep(s.stepNumber)}
                className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${getStepButtonClass(
                  isSelected,
                  isStepLocked || isStepSkipped,
                )}`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {renderStepLeadingIcon(
                    s.stepNumber,
                    isStepSkipped,
                    isStepCompleted,
                    isStepCurrent,
                    isAllowedParallel,
                    isSelected,
                  )}
                  <span className="truncate">{s.shortLabel}</span>
                </span>

                {renderStepStatusPill(
                  isStepCurrent,
                  isAllowedParallel,
                  isStepSkipped,
                  isStepCompleted,
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Forms & Records */}
      <div className="space-y-1 border-t border-border pt-4">
        <div className="px-2.5 pb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Forms &amp; Records
          </span>
        </div>

        <div className="space-y-0.5">
          {recordItems.map((item) => {
            const isSelected = activeView === item.value;

            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectRecord(item.value)}
                className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                  isSelected
                    ? 'bg-primary/10 font-semibold text-primary ring-1 ring-primary/25'
                    : 'text-text hover:bg-surface-hover'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={isSelected ? 'text-primary' : 'text-muted'}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
