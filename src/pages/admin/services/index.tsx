import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { endOfMonth, format, parseISO } from 'date-fns';
import { ChartArea, SearchX, Share2, Table, TrendingUp, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { AdminPageShell } from '@/components/layout';
import { AiBrandIcon, Button, EmptyState, LoadingState } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useServiceAttendanceRealtime, useServiceDashboardQuery } from '@/hooks/domain/services';

import {
  MissedCommitmentsModal,
  ServiceDashboardFilters,
  ServiceDashboardMetrics,
  ServiceDashboardRoleBreakdown,
  ServiceNavigationLinks,
  ShareServiceDashboardDialog,
  WeeklyDebriefModal,
} from './components';
import {
  type FilterMode,
  type ServiceTimeSlot,
  getLastSundayOfYear,
  getNearestPreviousSunday,
} from './constants';

export function AdminServicesPage() {
  const navigate = useNavigate();
  const { can } = useAdminAuthQuery();
  const [filterMode, setFilterMode] = useState<FilterMode>('sunday');

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isMissedModalOpen, setIsMissedModalOpen] = useState(false);
  const [isDebriefModalOpen, setIsDebriefModalOpen] = useState(false);
  const [missedModalSlot, setMissedModalSlot] = useState<ServiceTimeSlot | 'All'>('All');

  const handleOpenMissedModal = (slot: ServiceTimeSlot | 'All' = 'All') => {
    setMissedModalSlot(slot);
    setIsMissedModalOpen(true);
  };

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const [maxSunday] = useState<string>(() => getLastSundayOfYear(currentYear));

  const [selectedSunday, setSelectedSunday] = useState<string>(() => getNearestPreviousSunday());
  const [selectedYear, setSelectedYear] = useState<number>(() => currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => currentMonth);

  const queryFilters = useMemo(() => {
    if (filterMode === 'sunday') {
      const year = parseISO(selectedSunday).getFullYear();
      return { sunday_date: selectedSunday, year };
    }
    if (filterMode === 'month') {
      return { year: selectedYear, month: selectedMonth };
    }
    // Annual
    return { year: selectedYear };
  }, [filterMode, selectedSunday, selectedYear, selectedMonth]);

  const { data: stats, isLoading, isError } = useServiceDashboardQuery(queryFilters);

  const queryClient = useQueryClient();
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleAttendanceChange = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void queryClient.invalidateQueries({ queryKey: ['service-dashboard-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['missed-service-commitments'] });
    }, 1000);
  }, [queryClient]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  useServiceAttendanceRealtime(filterMode === 'sunday' ? selectedSunday : undefined, {
    onAttendanceChange: handleAttendanceChange,
  });

  const dateFilterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (filterMode === 'sunday' && selectedSunday) {
      params.set('service_start_date', selectedSunday);
      params.set('service_end_date', selectedSunday);
    } else if (filterMode === 'month' && !isNaN(selectedYear) && !isNaN(selectedMonth)) {
      const monthStart = new Date(selectedYear, selectedMonth - 1, 1);
      params.set('service_start_date', format(monthStart, 'yyyy-MM-dd'));
      params.set('service_end_date', format(endOfMonth(monthStart), 'yyyy-MM-dd'));
    } else if (filterMode === 'annual' && !isNaN(selectedYear)) {
      const annualEnd = `${selectedYear}-12-31`;
      params.set('service_start_date', `${selectedYear}-01-01`);
      params.set('service_end_date', annualEnd);
    }
    return params;
  }, [filterMode, selectedSunday, selectedYear, selectedMonth]);

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="Services Dashboard"
        description="Monitor service attendance and volunteer turn-up statistics."
        breadcrumbs={[{ label: 'Services' }]}
        actions={
          <>
            {can('canWriteAdminData') && (
              <Button
                className="w-full sm:w-auto sm:inline-flex"
                variant="primaryOutline"
                onClick={() => navigate(ROUTE_PATHS.adminServiceAttendanceMigration)}
              >
                <Upload className="mr-2 h-4 w-4" />
                Upload CSV
              </Button>
            )}
            <Button
              className="w-full md:hidden"
              onClick={() => navigate(ROUTE_PATHS.adminServiceAttendanceForecast)}
            >
              <TrendingUp className="mr-2 h-4 w-4" />
              Attendance Forecast
            </Button>
            <Button
              className="w-full md:hidden"
              onClick={() => navigate(ROUTE_PATHS.adminServiceAttendanceCommitment)}
            >
              <ChartArea className="mr-2 h-4 w-4" />
              Commitment Dashboard
            </Button>
            <Button
              className="w-full md:hidden"
              onClick={() => navigate(ROUTE_PATHS.adminServiceAttendanceData)}
            >
              <Table className="mr-2 h-4 w-4" />
              Attendance Data
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto sm:inline-flex"
              onClick={() => setIsShareModalOpen(true)}
              disabled={isLoading || isError || !stats}
            >
              <Share2 className="mr-1.5 h-4 w-4" />
              Share Dashboard
            </Button>
            <Button
              className="w-full sm:w-auto sm:inline-flex"
              onClick={() => setIsDebriefModalOpen(true)}
            >
              <AiBrandIcon className="h-6 w-6" />
              Executive Debrief
            </Button>
          </>
        }
      />
      <ServiceNavigationLinks />
      <AdminPageShell.Content>
        <ServiceDashboardFilters
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          selectedSunday={selectedSunday}
          onSelectedSundayChange={setSelectedSunday}
          selectedYear={selectedYear}
          onSelectedYearChange={setSelectedYear}
          selectedMonth={selectedMonth}
          onSelectedMonthChange={setSelectedMonth}
          maxSunday={maxSunday}
        />

        {(() => {
          if (isLoading) {
            return (
              <div className="flex h-64 items-center justify-center">
                <LoadingState message="Loading service metrics..." />
              </div>
            );
          }

          if (isError || !stats) {
            return (
              <EmptyState
                icon={<SearchX className="h-8 w-8 text-muted" />}
                title="Failed to load dashboard"
                description="There was an error fetching the service dashboard statistics."
              />
            );
          }

          return (
            <div className="space-y-6">
              <ServiceDashboardMetrics
                stats={stats}
                dateFilterParams={dateFilterParams}
                onViewMissed={handleOpenMissedModal}
              />
              <ServiceDashboardRoleBreakdown stats={stats} dateFilterParams={dateFilterParams} />
            </div>
          );
        })()}

        {stats && isShareModalOpen && (
          <ShareServiceDashboardDialog
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
            stats={stats}
            filterMode={filterMode}
            selectedSunday={selectedSunday}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
          />
        )}

        {isMissedModalOpen && (
          <MissedCommitmentsModal
            isOpen={isMissedModalOpen}
            onClose={() => setIsMissedModalOpen(false)}
            filterMode={filterMode}
            selectedSunday={selectedSunday}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            initialTimeSlot={missedModalSlot}
          />
        )}

        {isDebriefModalOpen && (
          <WeeklyDebriefModal
            isOpen={isDebriefModalOpen}
            onClose={() => setIsDebriefModalOpen(false)}
            selectedSunday={selectedSunday}
          />
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
