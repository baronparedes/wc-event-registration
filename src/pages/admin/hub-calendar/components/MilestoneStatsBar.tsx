import { Cake, HeartIcon, UserPlus } from 'lucide-react';

import type { MilestoneEntry } from '@/lib/domain/hub-calendar';

import { ExportMonthMilestonesButton } from './ExportMonthMilestonesButton';

type MilestoneStatsBarProps = {
  birthdayCount: number;
  anniversaryCount: number;
  recruitmentCount?: number;
  showRecruitmentStat?: boolean;
  currentMonthMilestoneEntries: MilestoneEntry[];
  viewYear: number;
  viewMonthIndex: number;
};

export function MilestoneStatsBar({
  birthdayCount,
  anniversaryCount,
  recruitmentCount = 0,
  showRecruitmentStat = false,
  currentMonthMilestoneEntries,
  viewYear,
  viewMonthIndex,
}: MilestoneStatsBarProps) {
  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Cake className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted">Birthdays this month</p>
            <p className="text-2xl font-bold text-text">{birthdayCount}</p>
          </div>
        </div>

        <div className="hidden h-10 w-px bg-border sm:block" />

        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <HeartIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted">Wedding Anniversaries</p>
            <p className="text-2xl font-bold text-text">{anniversaryCount}</p>
          </div>
        </div>

        {showRecruitmentStat && (
          <>
            <div className="hidden h-10 w-px bg-border sm:block" />

            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
                <UserPlus className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted">Scheduled Recruitments</p>
                <p className="text-2xl font-bold text-text">{recruitmentCount}</p>
              </div>
            </div>
          </>
        )}
      </div>

      <ExportMonthMilestonesButton
        milestoneEntries={currentMonthMilestoneEntries}
        year={viewYear}
        monthIndex={viewMonthIndex}
      />
    </div>
  );
}
