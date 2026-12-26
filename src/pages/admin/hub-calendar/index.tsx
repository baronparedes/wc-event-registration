import { ChevronLeft, ChevronRight } from 'lucide-react';

import { AdminPageShell } from '@/components/layout';
import { AlertBanner, Button, SectionCard } from '@/components/ui';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useHubCalendarRecruitmentsQuery } from '@/hooks/domain/hub-calendar';
import {
  type MemberScheduleEntry,
  useAdminMembersMilestonesQuery,
  useAdminMembersSchedulesQuery,
  useMembersAttendanceScoresQuery,
} from '@/hooks/domain/members';
import { useIsMobileViewport } from '@/hooks/utils';
import type { ScheduledRecruitmentEntry } from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';

import {
  DesktopScheduleCalendar,
  MilestoneStatsBar,
  MobileScheduleCalendar,
  SelectedDateDetails,
} from './components';
import { useHubCalendarData } from './hooks/useHubCalendarData';
import { useHubCalendarState } from './hooks/useHubCalendarState';

const EMPTY_SCHEDULE_ENTRIES: MemberScheduleEntry[] = [];
const EMPTY_MEMBERS: AdminMember[] = [];
const EMPTY_RECRUITMENTS: ScheduledRecruitmentEntry[] = [];

export function AdminHubCalendarPage() {
  const isMobileViewport = useIsMobileViewport();
  const { can } = useAdminAuthQuery();
  const canReviewRecruitment = can(['canReviewRecruitment', 'canManageRecruitment']);

  const schedulesQuery = useAdminMembersSchedulesQuery();
  const milestonesQuery = useAdminMembersMilestonesQuery();
  const attendanceScoresQuery = useMembersAttendanceScoresQuery();

  const {
    viewDate,
    viewYear,
    viewMonthIndex,
    selectedDayNumber,
    activeTab,
    selectedRole,
    selectedConfidence,
    searchQuery,
    isAtMinimumMonth,
    isAtMaximumMonth,
    isAtToday,
    setSelectedRole,
    setSelectedConfidence,
    setSearchQuery,
    handleTabChange,

    handlePreviousMonth,
    handleNextMonth,
    handleSelectWeek,
    handleToday,
    handleSelectDay,
  } = useHubCalendarState();

  const recruitmentsQuery = useHubCalendarRecruitmentsQuery(viewYear, viewMonthIndex, {
    enabled: canReviewRecruitment,
  });

  const scheduleEntries = schedulesQuery.data ?? EMPTY_SCHEDULE_ENTRIES;
  const members = milestonesQuery.data ?? EMPTY_MEMBERS;
  const attendanceScoreMap = attendanceScoresQuery.data;
  const scheduledRecruitments = canReviewRecruitment
    ? (recruitmentsQuery.data ?? EMPTY_RECRUITMENTS)
    : EMPTY_RECRUITMENTS;

  const isLoading =
    schedulesQuery.isLoading || milestonesQuery.isLoading || attendanceScoresQuery.isLoading;
  const error = schedulesQuery.error || milestonesQuery.error || attendanceScoresQuery.error;

  const {
    calendarCells,
    scheduleMap,
    excusedMap,
    milestoneMap,
    recruitmentMap,
    recruitmentCount,
    currentMonthMilestoneEntries,
    birthdayCount,
    anniversaryCount,
    selectedEntries,
    selectedMilestones,
    selectedRecruitments,
    isCurrentSelectedSunday,
    entriesByTimeSlot,
    monthWeeks,
    currentWeekNumber,
    weekOptions,
    mobileWeekCells,
  } = useHubCalendarData(
    scheduleEntries,
    members,
    viewYear,
    viewMonthIndex,
    selectedDayNumber,
    scheduledRecruitments,
  );

  const renderContent = () => {
    if (error) {
      return (
        <AlertBanner
          variant="error"
          description="Failed to load calendar schedules and milestones. Please refresh."
        />
      );
    }

    return (
      <div className="flex flex-col gap-4">
        <SectionCard>
          {/* Calendar Controls & Navigation */}
          <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-heading text-lg font-semibold text-text">Monthly View</h2>
              <p className="mt-0.5 text-xs text-muted">
                Navigate months to view commitments and milestones.
              </p>
            </div>

            <div className="w-full min-w-0 sm:w-[22rem]">
              <Button
                type="button"
                onClick={handleToday}
                disabled={isAtToday}
                className="h-12 w-full rounded-lg px-3 text-sm font-semibold mb-2"
              >
                Today
              </Button>
              <div className="grid w-full grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-2">
                <Button
                  type="button"
                  variant="primaryOutline"
                  onClick={handlePreviousMonth}
                  aria-label="Previous month"
                  disabled={isAtMinimumMonth}
                  className="h-12 w-12 px-0"
                >
                  <ChevronLeft className="h-6 w-6" />
                </Button>
                <label className="min-w-0 truncate rounded-lg border border-border bg-surface px-4 py-2 text-center text-base font-medium text-text sm:text-lg">
                  {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </label>
                <Button
                  type="button"
                  variant="primaryOutline"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  disabled={isAtMaximumMonth}
                  className="h-12 w-12 px-0"
                >
                  <ChevronRight className="h-6 w-6" />
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 min-w-0">
            {isMobileViewport ? (
              <MobileScheduleCalendar
                viewYear={viewYear}
                viewMonthIndex={viewMonthIndex}
                selectedDayNumber={selectedDayNumber}
                mobileWeekCells={mobileWeekCells}
                currentWeekNumber={currentWeekNumber}
                weekOptions={weekOptions}
                excusedMap={excusedMap}
                onSelectWeek={(week) => handleSelectWeek(week, monthWeeks)}
                onSelectDay={handleSelectDay}
              />
            ) : (
              <DesktopScheduleCalendar
                calendarCells={calendarCells}
                scheduleMap={scheduleMap}
                excusedMap={excusedMap}
                milestoneMap={milestoneMap}
                recruitmentMap={canReviewRecruitment ? recruitmentMap : undefined}
                selectedDayNumber={selectedDayNumber}
                onSelectDay={handleSelectDay}
              />
            )}
          </div>
        </SectionCard>
        <MilestoneStatsBar
          birthdayCount={birthdayCount}
          anniversaryCount={anniversaryCount}
          recruitmentCount={recruitmentCount}
          showRecruitmentStat={canReviewRecruitment}
          currentMonthMilestoneEntries={currentMonthMilestoneEntries}
          viewYear={viewYear}
          viewMonthIndex={viewMonthIndex}
        />
        <SelectedDateDetails
          viewYear={viewYear}
          viewMonthIndex={viewMonthIndex}
          selectedDayNumber={selectedDayNumber}
          selectedMilestones={selectedMilestones}
          selectedRecruitments={selectedRecruitments}
          showRecruitmentsSection={canReviewRecruitment}
          selectedEntries={selectedEntries}
          entriesByTimeSlot={entriesByTimeSlot}
          excusedMap={excusedMap}
          attendanceScoreMap={attendanceScoreMap}
          isCurrentSelectedSunday={isCurrentSelectedSunday}
          activeTab={activeTab}
          selectedRole={selectedRole}
          selectedConfidence={selectedConfidence}
          searchQuery={searchQuery}
          allMembers={members}
          allScheduleEntries={scheduleEntries}
          onTabChange={handleTabChange}
          onRoleChange={setSelectedRole}
          onConfidenceChange={setSelectedConfidence}
          onSearchQueryChange={setSearchQuery}
        />
      </div>
    );
  };

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        breadcrumbs={[{ label: 'Hub Calendar' }]}
        title="Hub Calendar"
        description="Overview of upcoming committed schedules and member milestones."
      />
      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading calendar data...">
        <div>{renderContent()}</div>
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
