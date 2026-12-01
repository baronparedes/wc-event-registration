import { CheckCircle2, Circle } from 'lucide-react';

import { Spinner } from '@/components/ui';
import type { GoogleMemberSyncProgress, GoogleMemberSyncStage } from '@/lib/domain/members';

export interface StreamProgressCardProps {
  title: string;
  stages: ReadonlyArray<{ key: GoogleMemberSyncStage; label: string }>;
  progress: GoogleMemberSyncProgress | null;
  showLiveCounts: boolean;
}

export function StreamProgressCard({
  title,
  stages,
  progress,
  showLiveCounts,
}: StreamProgressCardProps) {
  const activeStageIndex = progress ? stages.findIndex((item) => item.key === progress.stage) : -1;
  const percent = Math.max(0, Math.min(100, progress?.percent ?? 5));

  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface p-5" aria-live="polite">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold text-text">{title}</p>
            <p className="text-xs text-muted">
              {progress?.message ?? 'Connecting to Google Sheets...'}
            </p>
          </div>
          <span className="shrink-0 font-semibold tabular-nums text-primary">{percent}%</span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={title}
          className="h-2.5 w-full overflow-hidden rounded-full border border-border bg-background"
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>

        {progress?.total_batches !== undefined && progress.total_batches > 0 && (
          <p className="text-xs text-muted">
            Batch {progress.current_batch ?? 1} of {progress.total_batches}
            {progress.resolved_rows !== undefined && (
              <>
                {' '}
                &middot; {progress.processed_rows ?? 0} / {progress.resolved_rows} rows processed
              </>
            )}
          </p>
        )}
      </div>

      <ol className="space-y-2 rounded-xl border border-border bg-background p-4">
        {stages.map((stage, index) => {
          const isCompleted = activeStageIndex > index;
          const isCurrent = activeStageIndex === index;

          let stageIcon = <Circle className="h-4 w-4 shrink-0 text-muted" />;
          let stageTextClass = 'text-muted';
          if (isCompleted) {
            stageIcon = <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />;
            stageTextClass = 'text-text';
          } else if (isCurrent) {
            stageIcon = <Spinner size="sm" className="shrink-0" />;
            stageTextClass = 'font-medium text-text';
          }

          return (
            <li key={stage.key} className="flex items-center gap-2.5 text-sm">
              {stageIcon}
              <span className={stageTextClass}>{stage.label}</span>
            </li>
          );
        })}
      </ol>

      {showLiveCounts && progress?.total_sheet_rows !== undefined && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted">Sheet Rows</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-text">
              {progress.total_sheet_rows}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted">Inserted</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-text">
              {progress.inserted_count ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted">Updated</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-text">
              {progress.updated_count ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted">Skipped</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-text">
              {progress.skipped_count ?? 0}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
