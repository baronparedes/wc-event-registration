import { useMemo, useState } from 'react';

import { SectionCard } from '@/components/ui';
import { type ExcusedMemberRecord, useGetMemberExcusedSchedule } from '@/hooks/domain/members';
import {
  useMemberServiceExcusesQuery,
  useServiceAttendanceQuery,
  useServiceExceptionDatesQuery,
  useUserCommitmentHistoryQuery,
} from '@/hooks/domain/services';
import {
  MATRIX_TIME_SLOTS,
  SERVICE_SUNDAY_KEYS,
  type ServiceSundayKey,
  computeMatrixGrid,
  getDefaultSundayKeyForMonth,
  getMonthSundays,
  getNonSundayAttendances,
  toISODate,
} from '@/lib/domain/services';

import {
  FiledExcusesModal,
  NonSundayAttendanceList,
  RequestLongLeaveModal,
  ServiceAttendanceDesktopMatrix,
  ServiceAttendanceHeaderControls,
  ServiceAttendanceLegend,
  ServiceAttendanceMobileCards,
  ServiceAttendanceMonthSummary,
} from './service-attendance';

const EMPTY_EXCUSED_RECORDS: ExcusedMemberRecord[] = [];

interface ServiceAttendanceHistoryTabProps {
  memberId: string;
  memberCode?: string;
  metadata?: Record<string, string>;
  isAdminView?: boolean;
  memberName?: string;
}

export function ServiceAttendanceHistoryTab({
  memberId,
  metadata,
  isAdminView = false,
  memberName,
}: ServiceAttendanceHistoryTabProps) {
  const [isExcusesModalOpen, setIsExcusesModalOpen] = useState(false);
  const [isLongLeaveModalOpen, setIsLongLeaveModalOpen] = useState(false);
  const { data: filedExcuses = [] } = useMemberServiceExcusesQuery(memberId);

  const today = useMemo(() => new Date(), []);
  const todayStr = toISODate(today);
  const [viewDate, setViewDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedSundayKey, setSelectedSundayKey] = useState<ServiceSundayKey>(() =>
    getDefaultSundayKeyForMonth(
      getMonthSundays(today.getFullYear(), today.getMonth()),
      todayStr,
      true,
    ),
  );

  const viewYear = viewDate.getFullYear();
  const viewMonthIndex = viewDate.getMonth();

  const isAtToday = viewYear === today.getFullYear() && viewMonthIndex === today.getMonth();

  const firstDayOfMonth = new Date(viewYear, viewMonthIndex, 1);
  const lastDayOfMonth = new Date(viewYear, viewMonthIndex + 1, 0);

  const startDateStr = toISODate(firstDayOfMonth);
  const endDateStr = toISODate(lastDayOfMonth);

  const attendanceQuery = useServiceAttendanceQuery({
    user_id: memberId,
    start_date: startDateStr,
    end_date: endDateStr,
  });
  const attendance = useMemo(
    () => attendanceQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [attendanceQuery.data],
  );
  const isAttendanceLoading = attendanceQuery.isLoading;
  const isAttendanceFetching = attendanceQuery.isFetching;
  const isAttendanceError = Boolean(attendanceQuery.isError);

  const {
    data: snapshots = [],
    isLoading: isSnapshotsLoading,
    isFetching: isSnapshotsFetching,
    isError: isSnapshotsError,
  } = useUserCommitmentHistoryQuery(memberId);

  const { data: exceptionDates = [] } = useServiceExceptionDatesQuery();

  const isLoading = isAttendanceLoading || isSnapshotsLoading;
  const isFetching = isAttendanceFetching || isSnapshotsFetching;
  const isError = isAttendanceError || isSnapshotsError;
  const isLoadingAttendance = isAttendanceLoading;

  const memberScheduleQuery = useGetMemberExcusedSchedule(viewYear, viewMonthIndex, memberId);

  const isExcusedLoading =
    memberScheduleQuery.isLoading ||
    memberScheduleQuery.isPlaceholderData ||
    memberScheduleQuery.isFetching ||
    memberScheduleQuery.data === undefined;

  const excusedRecords = memberScheduleQuery.data ?? EMPTY_EXCUSED_RECORDS;

  const isInitialLoading = isLoading && attendance.length === 0;

  const currentYear = today.getFullYear();
  const years = useMemo(() => {
    const startYear = 2025;
    const maxYear = Math.max(currentYear + 1, viewYear);
    const minYear = Math.min(startYear, viewYear);
    return Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
  }, [currentYear, viewYear]);

  const monthOnlyName = viewDate.toLocaleDateString(undefined, { month: 'long' });
  const fullMonthName = `${monthOnlyName} ${viewYear}`;

  const sundays = useMemo(
    () => getMonthSundays(viewYear, viewMonthIndex),
    [viewYear, viewMonthIndex],
  );

  const matrixGrid = useMemo(
    () =>
      computeMatrixGrid(
        sundays,
        attendance,
        metadata,
        snapshots,
        excusedRecords,
        todayStr,
        isLoadingAttendance,
        isExcusedLoading,
        exceptionDates,
      ),
    [
      sundays,
      attendance,
      metadata,
      snapshots,
      excusedRecords,
      todayStr,
      isLoadingAttendance,
      isExcusedLoading,
      exceptionDates,
    ],
  );

  const nonSundayAttendances = useMemo(
    () => (!isLoadingAttendance ? getNonSundayAttendances(attendance, sundays) : []),
    [attendance, sundays, isLoadingAttendance],
  );

  const missedCount = useMemo(() => {
    let count = 0;
    for (const key of SERVICE_SUNDAY_KEYS) {
      for (const slot of MATRIX_TIME_SLOTS) {
        if (matrixGrid[key]?.[slot]?.status === 'missed_committed') {
          count++;
        }
      }
    }
    return count;
  }, [matrixGrid]);

  const updateViewMonth = (nextYear: number, nextMonthIndex: number) => {
    setViewDate(new Date(nextYear, nextMonthIndex, 1));
    const isNextCurrentMonth =
      nextYear === today.getFullYear() && nextMonthIndex === today.getMonth();
    setSelectedSundayKey(
      getDefaultSundayKeyForMonth(
        getMonthSundays(nextYear, nextMonthIndex),
        todayStr,
        isNextCurrentMonth,
      ),
    );
  };

  const handlePreviousMonth = () => {
    if (viewMonthIndex > 0) {
      updateViewMonth(viewYear, viewMonthIndex - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonthIndex < 11) {
      updateViewMonth(viewYear, viewMonthIndex + 1);
    }
  };

  const handleToday = () => {
    updateViewMonth(today.getFullYear(), today.getMonth());
  };

  const handleSelectYear = (selectedYearStr: string) => {
    const selectedYear = Number.parseInt(selectedYearStr, 10);
    if (!Number.isNaN(selectedYear)) {
      updateViewMonth(selectedYear, viewMonthIndex);
    }
  };

  return (
    <SectionCard
      title="Service Commitment History"
      subtitle="View your service attendance by month."
      headerAction={
        <ServiceAttendanceHeaderControls
          viewYear={viewYear}
          viewMonthIndex={viewMonthIndex}
          monthOnlyName={monthOnlyName}
          isAtToday={isAtToday}
          years={years}
          onToday={handleToday}
          onSelectYear={handleSelectYear}
          onPreviousMonth={handlePreviousMonth}
          onNextMonth={handleNextMonth}
          onViewExcuses={() => setIsExcusesModalOpen(true)}
          excuseCount={filedExcuses.length}
          onRequestLongLeave={() => setIsLongLeaveModalOpen(true)}
          longLeaveButtonLabel={isAdminView ? 'File Long Leave' : 'Request Long Leave'}
        />
      }
    >
      <div className="mt-4">
        {isInitialLoading && <p className="text-base text-muted">Loading attendance history...</p>}
        {isError && attendance.length === 0 && (
          <p className="text-base text-danger">Failed to load attendance history.</p>
        )}

        {!isInitialLoading && (!isError || attendance.length > 0) && (
          <div
            className={`space-y-4 transition-opacity duration-150 ${
              isFetching ? 'opacity-70' : 'opacity-100'
            }`}
          >
            <ServiceAttendanceMonthSummary
              attendanceCount={attendance.length}
              fullMonthName={fullMonthName}
              missedCount={missedCount}
              isFetching={isFetching}
            />
            <ServiceAttendanceMobileCards
              sundays={sundays}
              matrixGrid={matrixGrid}
              selectedSundayKey={selectedSundayKey}
              onSelectSundayKey={setSelectedSundayKey}
            />
            <ServiceAttendanceDesktopMatrix sundays={sundays} matrixGrid={matrixGrid} />
            {!isLoadingAttendance && <NonSundayAttendanceList records={nonSundayAttendances} />}
            <ServiceAttendanceLegend />
          </div>
        )}
      </div>

      <FiledExcusesModal
        isOpen={isExcusesModalOpen}
        onClose={() => setIsExcusesModalOpen(false)}
        userId={memberId}
      />

      <RequestLongLeaveModal
        isOpen={isLongLeaveModalOpen}
        onClose={() => setIsLongLeaveModalOpen(false)}
        userId={memberId}
        memberName={memberName}
        isAdminView={isAdminView}
      />
    </SectionCard>
  );
}
