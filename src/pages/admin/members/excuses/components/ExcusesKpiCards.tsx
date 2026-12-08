import { CalendarCheck, CalendarClock, CalendarOff, Clock } from 'lucide-react';

import { StatCard } from '@/components/ui';
import {
  type MemberExcuseKpiFilter,
  type MemberExcusesDashboardSummary,
  RETURNING_SOON_WINDOW_DAYS,
  formatIsoDateShort,
} from '@/lib/domain/members';

export interface ExcusesKpiCardsProps {
  data: MemberExcusesDashboardSummary;
  activeKpiFilter: MemberExcuseKpiFilter;
  onSelectKpiFilter: (filter: MemberExcuseKpiFilter) => void;
}

export function ExcusesKpiCards({
  data,
  activeKpiFilter,
  onSelectKpiFilter,
}: ExcusesKpiCardsProps) {
  const { kpis, nextSundayDate } = data;
  const formattedNextSunday = formatIsoDateShort(nextSundayDate);

  const handleToggle = (target: MemberExcuseKpiFilter) => {
    onSelectKpiFilter(activeKpiFilter === target ? 'all' : target);
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <button
        type="button"
        onClick={() => handleToggle('on_long_leave')}
        aria-pressed={activeKpiFilter === 'on_long_leave'}
        aria-label={`Filter by currently on long leave (${kpis.currentlyOnLongLeaveCount})`}
        className={`group text-left rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          activeKpiFilter === 'on_long_leave' ? 'ring-2 ring-primary' : ''
        }`}
      >
        <StatCard
          title="Currently on Long Leave"
          value={kpis.currentlyOnLongLeaveCount}
          subtitle="Approved leaves active today"
          icon={<CalendarOff className="h-4 w-4" />}
          variant="primary"
          className="h-full transition-colors group-hover:border-primary/60 group-hover:bg-primary/5"
        />
      </button>

      <button
        type="button"
        onClick={() => handleToggle('upcoming_sunday')}
        aria-pressed={activeKpiFilter === 'upcoming_sunday'}
        aria-label={`Filter by upcoming Sunday excuses (${kpis.upcomingSundayExcusesCount})`}
        className={`group text-left rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          activeKpiFilter === 'upcoming_sunday' ? 'ring-2 ring-primary' : ''
        }`}
      >
        <StatCard
          title="Upcoming Sunday Excuses"
          value={kpis.upcomingSundayExcusesCount}
          subtitle={`Approved for ${formattedNextSunday}`}
          icon={<CalendarClock className="h-4 w-4" />}
          variant="secondary"
          className="h-full transition-colors group-hover:border-primary/60 group-hover:bg-primary/5"
        />
      </button>

      <button
        type="button"
        onClick={() => handleToggle('pending_long_leave')}
        aria-pressed={activeKpiFilter === 'pending_long_leave'}
        aria-label={`Filter by pending long leaves (${kpis.pendingLongLeavesCount})`}
        className={`group text-left rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          activeKpiFilter === 'pending_long_leave' ? 'ring-2 ring-primary' : ''
        }`}
      >
        <StatCard
          title="Pending Long Leaves"
          value={kpis.pendingLongLeavesCount}
          subtitle="Awaiting approval review"
          icon={<Clock className="h-4 w-4" />}
          variant="accent"
          className="h-full transition-colors group-hover:border-primary/60 group-hover:bg-primary/5"
        />
      </button>

      <button
        type="button"
        onClick={() => handleToggle('returning_soon')}
        aria-pressed={activeKpiFilter === 'returning_soon'}
        aria-label={`Filter by returning soon (${kpis.returningSoonCount})`}
        className={`group text-left rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          activeKpiFilter === 'returning_soon' ? 'ring-2 ring-primary' : ''
        }`}
      >
        <StatCard
          title="Returning Soon"
          value={kpis.returningSoonCount}
          subtitle={`Ending within ${RETURNING_SOON_WINDOW_DAYS} days`}
          icon={<CalendarCheck className="h-4 w-4" />}
          variant="tertiary"
          className="h-full transition-colors group-hover:border-primary/60 group-hover:bg-primary/5"
        />
      </button>
    </div>
  );
}
