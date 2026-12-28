import { BarChart3, CheckCircle2, Clock } from 'lucide-react';

import { Badge, BrandAvatar } from '@/components/ui';
import { LEGAL_CONFIG } from '@/config/constants';
import type { TimeSlot } from '@/hooks/domain/members';

import type { SlotStaffingForecast } from '../utils';

export type SundayForecastSummaryShareCardProps = {
  formattedDate: string;
  isoDateKey: string;
  forecast: SlotStaffingForecast;
};

const SLOT_LABELS: Record<TimeSlot, string> = {
  '9AM': '9:00 AM',
  '12NN': '12:00 NN',
  '3PM': '3:00 PM',
};

function getSessionLabel(slot: TimeSlot | 'ALL'): string {
  if (slot === 'ALL') return 'All Services';
  return `${SLOT_LABELS[slot]} Service`;
}

export function SundayForecastSummaryShareCard({
  formattedDate,
  isoDateKey,
  forecast,
}: SundayForecastSummaryShareCardProps) {
  const hasDeficit = forecast.totalNeeded > 0;
  const totalScheduled = forecast.totalCommitted + forecast.totalExcused;
  const totalSurplus = Math.max(0, forecast.totalExpectedTurnup - forecast.totalTarget);
  const slotBreakdowns = forecast.slotBreakdowns ?? [];

  let overallStatusBadge = <Badge variant="outline">No Target Set</Badge>;
  if (hasDeficit) {
    overallStatusBadge = (
      <Badge variant="accent" icon={<BarChart3 className="h-4 w-4" />}>
        {forecast.totalNeeded} Still Needed
      </Badge>
    );
  } else if (forecast.totalTarget > 0) {
    overallStatusBadge = (
      <Badge icon={<CheckCircle2 className="h-4 w-4" />}>
        Target Met{totalSurplus > 0 ? ` (+${totalSurplus})` : ''}
      </Badge>
    );
  }

  return (
    <div
      style={{ width: '960px', minWidth: '960px', maxWidth: '960px' }}
      className="w-[960px] min-w-[960px] max-w-[960px] shrink-0 box-border bg-surface p-10 text-text"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border pb-6">
        <div className="flex items-center gap-4">
          <BrandAvatar size="md" alt={LEGAL_CONFIG.appName} />
          <div>
            <h1 className="text-4xl font-extrabold uppercase tracking-tight text-text">
              Attendance Forecast
            </h1>
            <p className="text-base font-semibold text-muted mt-0.5">{formattedDate}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">{overallStatusBadge}</div>
      </div>

      {/* Overall Summary Strip */}
      <div className="mt-6 grid grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-border bg-surface-hover/30 p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">
            Total Target
          </span>
          <div className="mt-1 text-3xl font-black tabular-nums text-text">
            {forecast.totalTarget}
          </div>
          <p className="mt-0.5 text-xs text-muted">Across all services</p>
        </div>

        <div className="rounded-xl border border-border bg-surface-hover/30 p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Scheduled</span>
          <div className="mt-1 text-3xl font-black tabular-nums text-text">{totalScheduled}</div>
          <p className="mt-0.5 text-xs text-muted">
            {forecast.totalExcused > 0 ? `${forecast.totalExcused} excused` : 'No excused'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface-hover/30 p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">
            Expected Turnup
          </span>
          <div className="mt-1 text-3xl font-black tabular-nums text-text">
            ~{forecast.totalExpectedTurnup}
          </div>
          <p className="mt-0.5 text-xs text-muted">Forecasted volunteers</p>
        </div>

        <div className="rounded-xl border border-border bg-surface-hover/30 p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Fulfillment</span>
          <div className="mt-1 text-3xl font-black tabular-nums text-text">
            {forecast.overallFulfillmentPercentage}%
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-border overflow-hidden">
            <div
              className={`h-full rounded-full ${hasDeficit ? 'bg-accent' : 'bg-primary'}`}
              style={{
                width: `${Math.min(100, Math.max(0, forecast.overallFulfillmentPercentage))}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* 3 Stacked Full-Width Service Tables */}
      {slotBreakdowns.length > 0 && (
        <div className="mt-6 space-y-5">
          {slotBreakdowns.map((slotForecast) => {
            const slotDeficit = slotForecast.totalNeeded > 0;
            const slotFilled = slotForecast.totalNeeded === 0 && slotForecast.totalTarget > 0;
            const slotTotalScheduled = slotForecast.totalCommitted + slotForecast.totalExcused;

            let slotStatusBadge = (
              <Badge variant="outline" className="text-xs whitespace-nowrap">
                No Target
              </Badge>
            );
            if (slotDeficit) {
              slotStatusBadge = (
                <Badge variant="accent" className="text-xs font-bold whitespace-nowrap">
                  {slotForecast.totalNeeded} Short
                </Badge>
              );
            } else if (slotFilled) {
              slotStatusBadge = (
                <Badge className="text-xs font-bold whitespace-nowrap">Target Met</Badge>
              );
            }

            return (
              <div
                key={slotForecast.slot}
                className="overflow-hidden rounded-xl border border-border bg-surface"
              >
                {/* Session Header */}
                <div className="flex items-center justify-between gap-4 border-b border-border bg-surface-hover/40 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <h2 className="text-sm font-bold uppercase tracking-wide text-text">
                      {getSessionLabel(slotForecast.slot)}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-muted tabular-nums">
                      Target:{' '}
                      <strong className="font-bold text-text">{slotForecast.totalTarget}</strong> •
                      Scheduled:{' '}
                      <strong className="font-bold text-text">{slotTotalScheduled}</strong> •
                      Expected:{' '}
                      <strong className="font-bold text-text">
                        ~{slotForecast.totalExpectedTurnup}
                      </strong>
                      {slotForecast.totalExcused > 0 && (
                        <>
                          {' '}
                          • Excused:{' '}
                          <strong className="font-bold text-text">
                            {slotForecast.totalExcused}
                          </strong>
                        </>
                      )}
                    </span>
                    {slotStatusBadge}
                  </div>
                </div>

                {/* Horizontal Metrics Table */}
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border/80 bg-surface-hover/20 text-xs font-bold uppercase tracking-wider text-muted">
                      <th className="px-4 py-2.5 text-left">Role</th>
                      <th className="px-3 py-2.5 text-center">Target</th>
                      <th className="px-3 py-2.5 text-center">Scheduled</th>
                      <th className="px-3 py-2.5 text-center">Excused</th>
                      <th className="px-3 py-2.5 text-center">Expected</th>
                      <th className="px-4 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {slotForecast.roleBreakdown.map((item) => {
                      const roleDeficit = item.needed > 0;
                      const roleFilled = item.needed === 0 && item.target > 0;

                      let roleStatusPill = (
                        <Badge variant="outline" className="px-2.5 py-0.5 text-xs">
                          No Target
                        </Badge>
                      );
                      if (roleDeficit) {
                        roleStatusPill = (
                          <Badge variant="accent" className="px-2.5 py-0.5 text-xs font-bold">
                            Need {item.needed}
                          </Badge>
                        );
                      } else if (roleFilled) {
                        roleStatusPill = (
                          <Badge className="px-2.5 py-0.5 text-xs font-bold">Filled</Badge>
                        );
                      }

                      return (
                        <tr key={item.role}>
                          <td className="px-4 py-2.5 font-semibold text-text">{item.role}</td>
                          <td className="px-3 py-2.5 text-center tabular-nums text-text">
                            {item.target}
                          </td>
                          <td className="px-3 py-2.5 text-center tabular-nums text-text">
                            {item.committed + item.excused}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-center tabular-nums ${
                              item.excused > 0 ? 'font-semibold text-text' : 'text-muted'
                            }`}
                          >
                            {item.excused}
                          </td>
                          <td className="px-3 py-2.5 text-center font-semibold tabular-nums text-text">
                            ~{item.expectedTurnup}
                          </td>
                          <td className="px-4 py-2.5 text-right">{roleStatusPill}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-surface-hover/30 font-bold text-text">
                      <td className="px-4 py-2.5 text-left uppercase tracking-wider text-xs text-muted">
                        Total
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        {slotForecast.totalTarget}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">{slotTotalScheduled}</td>
                      <td
                        className={`px-3 py-2.5 text-center tabular-nums ${
                          slotForecast.totalExcused > 0 ? 'text-text' : 'text-muted'
                        }`}
                      >
                        {slotForecast.totalExcused}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        ~{slotForecast.totalExpectedTurnup}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-xs text-muted">
                        {slotForecast.overallFulfillmentPercentage}% filled
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer */}
      <div className="mt-7 border-t border-border/60 pt-4 space-y-1.5">
        <p className="text-xs text-muted">
          * Expected turnup is forecasted from historical attendance confidence.
        </p>
        <div className="flex items-center justify-between text-sm text-muted">
          <span>Generated via {LEGAL_CONFIG.appName}</span>
          <span>{isoDateKey} • Attendance Forecast</span>
        </div>
      </div>
    </div>
  );
}
