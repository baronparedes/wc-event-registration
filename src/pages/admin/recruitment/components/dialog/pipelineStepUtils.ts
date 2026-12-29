import type {
  RecruitmentApplication,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

export function isStep3CompletedInParallel(
  application: Pick<RecruitmentApplication, 'current_step'>,
  transactions: Pick<
    RecruitmentPipelineTransaction,
    'step_number' | 'attempt_number' | 'created_at' | 'status'
  >[],
): boolean {
  if (application.current_step !== 2) return false;

  const latestStep3Tx = transactions
    .filter((t) => t.step_number === 3)
    .sort((a, b) => {
      if (a.attempt_number !== b.attempt_number) return b.attempt_number - a.attempt_number;
      if (a.created_at > b.created_at) return -1;
      if (a.created_at < b.created_at) return 1;
      return 0;
    })[0];

  return latestStep3Tx?.status === 'completed';
}
