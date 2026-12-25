import type { RecruitmentApplicationStatus, RecruitmentRole, RecruitmentStepKey } from '../types';
import type { RecruitmentImportPipelineTx } from './types';

export interface StepInferenceParams {
  status: RecruitmentApplicationStatus;
  desiredRole: RecruitmentRole;
  createdAt: string;
  startedOn: string | null;
  scheduledInterview: string | null;
  scheduledOrientation: string | null;
  scheduledObservation: string | null;
  scheduledEvaluation: string | null;
  scheduledOnboarding: string | null;
}

export function inferRecruitmentPipelineStepAndTransactions(params: StepInferenceParams): {
  inferredStep: number;
  transactions: RecruitmentImportPipelineTx[];
} {
  const {
    status,
    desiredRole,
    createdAt,
    startedOn,
    scheduledInterview,
    scheduledOrientation,
    scheduledObservation,
    scheduledEvaluation,
    scheduledOnboarding,
  } = params;

  let inferredStep = 2;
  const transactions: RecruitmentImportPipelineTx[] = [
    {
      step_number: 1,
      step_key: 'register',
      attempt_number: 1,
      transaction_type: 'completed',
      status: 'completed',
      completed_at: createdAt,
    },
  ];

  if (status === 'deployed') {
    inferredStep = 9;
    const stepKeys: RecruitmentStepKey[] = [
      'interview',
      'orientation',
      'observation',
      'evaluation',
      'onboarding',
      'vmt_registration',
      'rfid_releasing',
      'deployment',
    ];
    stepKeys.forEach((key, idx) => {
      const stepNum = idx + 2;
      if (stepNum === 6 && desiredRole !== 'Prayer Coach') {
        transactions.push({
          step_number: stepNum,
          step_key: key,
          attempt_number: 1,
          transaction_type: 'skipped',
          status: 'skipped',
        });
      } else {
        transactions.push({
          step_number: stepNum,
          step_key: key,
          attempt_number: 1,
          transaction_type: 'completed',
          status: 'completed',
          completed_at: startedOn ? `${startedOn}T00:00:00Z` : createdAt,
        });
      }
    });
    return { inferredStep, transactions };
  }

  if (scheduledInterview) {
    transactions.push({
      step_number: 2,
      step_key: 'interview',
      attempt_number: 1,
      transaction_type: scheduledOrientation ? 'completed' : 'scheduled',
      status: scheduledOrientation ? 'completed' : 'scheduled',
      scheduled_at: scheduledInterview,
      completed_at: scheduledOrientation ? scheduledInterview : null,
    });
    inferredStep = 2;
  }

  if (scheduledOrientation) {
    transactions.push({
      step_number: 3,
      step_key: 'orientation',
      attempt_number: 1,
      transaction_type: scheduledObservation ? 'completed' : 'scheduled',
      status: scheduledObservation ? 'completed' : 'scheduled',
      scheduled_at: scheduledOrientation,
      completed_at: scheduledObservation ? scheduledOrientation : null,
    });
    inferredStep = 3;
  }

  if (scheduledObservation) {
    transactions.push({
      step_number: 4,
      step_key: 'observation',
      attempt_number: 1,
      transaction_type: scheduledEvaluation ? 'completed' : 'scheduled',
      status: scheduledEvaluation ? 'completed' : 'scheduled',
      scheduled_at: scheduledObservation,
      completed_at: scheduledEvaluation ? scheduledObservation : null,
    });
    inferredStep = 4;
  }

  if (scheduledEvaluation) {
    transactions.push({
      step_number: 5,
      step_key: 'evaluation',
      attempt_number: 1,
      transaction_type: scheduledOnboarding ? 'completed' : 'scheduled',
      status: scheduledOnboarding ? 'completed' : 'scheduled',
      scheduled_at: scheduledEvaluation,
      completed_at: scheduledOnboarding ? scheduledEvaluation : null,
    });
    inferredStep = 5;
  }

  if (scheduledOnboarding && desiredRole === 'Prayer Coach') {
    transactions.push({
      step_number: 6,
      step_key: 'onboarding',
      attempt_number: 1,
      transaction_type: 'scheduled',
      status: 'scheduled',
      scheduled_at: scheduledOnboarding,
    });
    inferredStep = 6;
  }

  return { inferredStep, transactions };
}
