import { CheckCircle2, Info, Users } from 'lucide-react';

import { AlertBanner, Badge } from '@/components/ui';
import type { ExcuseSlotForecast, ExcuseSundayForecastResponse } from '@/lib/domain/services';

import { formatServiceSlots, formatSundayDisplay } from '../utils';

export type SundayExcuseForecastPanelProps = {
  requestDate?: string;
  selectedServices: string[];
  forecast?: ExcuseSundayForecastResponse;
  isLoading: boolean;
  isError: boolean;
};

const SLOT_LABELS: Record<ExcuseSlotForecast['slot'], string> = {
  '9AM': '9:00 AM',
  '12NN': '12:00 NN',
  '3PM': '3:00 PM',
};

function renderForecastSlotBadge(slot: ExcuseSlotForecast) {
  if (slot.isMemberAlreadyExcused) {
    return (
      <Badge variant="secondary" className="text-[11px]">
        Already Excused
      </Badge>
    );
  }
  if (slot.deficit > 0) {
    return (
      <Badge variant="accent" className="text-[11px]">
        Short by {slot.deficit}
      </Badge>
    );
  }
  return (
    <Badge variant="default" className="text-[11px]">
      <CheckCircle2 className="mr-1 inline h-3 w-3" aria-hidden="true" />
      Target Met{slot.surplus > 0 ? ` (+${slot.surplus})` : ''}
    </Badge>
  );
}

export function SundayExcuseForecastPanel({
  requestDate,
  selectedServices,
  forecast,
  isLoading,
  isError,
}: SundayExcuseForecastPanelProps) {
  if (!requestDate) {
    return null;
  }

  if (isLoading) {
    return (
      <section
        aria-label="Sunday staffing forecast"
        aria-busy="true"
        className="rounded-xl border border-border bg-surface-subtle p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="h-4 w-48 animate-pulse rounded bg-border/60" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-border/60" />
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="rounded-lg border border-border bg-surface p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="h-4 w-16 animate-pulse rounded bg-border/60" />
                <div className="h-5 w-20 animate-pulse rounded-full bg-border/60" />
              </div>
              <div className="h-5 w-28 animate-pulse rounded bg-border/60" />
              <div className="h-3 w-32 animate-pulse rounded bg-border/50" />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted">Loading Sunday staffing forecast...</p>
      </section>
    );
  }

  if (isError || !forecast || !forecast.slots || !forecast.requestDate) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted"
      >
        <Info className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        <span>
          Staffing forecast is temporarily unavailable. You can still proceed with your excuse
          request.
        </span>
      </div>
    );
  }

  const slots = forecast.slots;
  const roleLabel = forecast.roleLabel ?? 'All Roles';
  const ordinalLabel = forecast.ordinalLabel ?? '';

  const shortSelectedSlots = slots.filter((slot) => {
    const isSelected = selectedServices.includes(slot.slot);
    if (!isSelected || slot.isMemberAlreadyExcused) return false;
    return slot.deficit > 0 || slot.projectedDeficitIfExcused > 0;
  });

  return (
    <section
      aria-label="Sunday staffing forecast"
      className="rounded-xl border border-border bg-surface-subtle p-4 space-y-3"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-text">{roleLabel} Staffing Forecast</h4>
            <p className="text-xs text-muted">
              {ordinalLabel ? `${ordinalLabel} · ` : ''}
              {formatSundayDisplay(forecast.requestDate)}
            </p>
          </div>
        </div>

        <Badge variant="outline" className="text-xs">
          {forecast.isRoleFiltered ? 'Your Role' : 'All Roles'}
        </Badge>
      </div>

      {/* Slot Summary Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {slots.map((slot) => {
          const isSelected = selectedServices.includes(slot.slot);
          const showProjectedImpact =
            isSelected && slot.isMemberScheduled && !slot.isMemberAlreadyExcused;
          const slotLabel = SLOT_LABELS[slot.slot];

          return (
            <div
              key={slot.slot}
              data-testid={`forecast-slot-${slot.slot}`}
              className={`flex flex-col justify-between rounded-lg border p-3 transition ${
                isSelected
                  ? 'border-primary bg-surface ring-1 ring-primary/40'
                  : 'border-border bg-surface'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-sm font-semibold text-text">{slotLabel}</span>
                  {renderForecastSlotBadge(slot)}
                </div>

                <div className="text-sm font-medium tabular-nums text-text">
                  ~{slot.expectedTurnup}{' '}
                  <span className="text-xs font-normal text-muted">/ {slot.target} target</span>
                </div>

                <p className="text-xs text-muted tabular-nums">
                  {slot.scheduled} scheduled · {slot.excused} excused
                </p>
              </div>

              {showProjectedImpact && (
                <div className="mt-2.5 border-t border-border pt-2 text-xs">
                  <span className="text-muted">If excused: </span>
                  <span className="font-semibold tabular-nums text-text">
                    ~{slot.expectedTurnup} → ~{slot.projectedExpectedTurnupIfExcused}
                  </span>{' '}
                  {slot.projectedDeficitIfExcused > 0 ? (
                    <span className="font-medium text-amber-700 dark:text-amber-300">
                      ({slot.projectedDeficitIfExcused} short)
                    </span>
                  ) : (
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      (still meets target)
                    </span>
                  )}
                </div>
              )}

              {isSelected && !slot.isMemberScheduled && !slot.isMemberAlreadyExcused && (
                <p className="mt-2.5 border-t border-border pt-2 text-xs text-muted">
                  Not on your regular schedule
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Gentle Warning Callout for Short-Staffed Selected Slots */}
      {shortSelectedSlots.length > 0 && (
        <AlertBanner
          variant="warning"
          title="Heads up: Low coverage on your selected slot(s)"
          description={
            <>
              <strong>{formatServiceSlots(shortSelectedSlots.map((s) => s.slot))}</strong>{' '}
              {shortSelectedSlots.length === 1 ? 'is' : 'are'} projected to be below target for{' '}
              {roleLabel}. This is shared for transparency so you can decide whether to proceed —
              you may still submit your excuse below if needed.
            </>
          }
        />
      )}
    </section>
  );
}
