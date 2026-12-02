import { CalendarCheck2, CheckCircle2 } from 'lucide-react';

import { AlertBanner, Badge, Button, Dialog } from '@/components/ui';
import type { ExcuseSlotForecast, ExcuseSundayForecastResponse } from '@/lib/domain/services';

import type { ExcuseFormValues } from '../hooks/useExcuseRequestPageState';
import { formatServiceSlots, formatSundayDisplay } from '../utils';

export type ExcuseSubmitConfirmDialogProps = {
  isOpen: boolean;
  pendingData: ExcuseFormValues | null;
  forecast?: ExcuseSundayForecastResponse;
  isSubmitting: boolean;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

const SLOT_LABELS: Record<ExcuseSlotForecast['slot'], string> = {
  '9AM': '9:00 AM',
  '12NN': '12:00 NN',
  '3PM': '3:00 PM',
};

function renderConfirmSlotBadge(slot: ExcuseSlotForecast) {
  if (slot.isMemberAlreadyExcused) {
    return (
      <Badge variant="secondary" className="text-xs">
        Already Excused
      </Badge>
    );
  }
  if (slot.projectedDeficitIfExcused > 0) {
    return (
      <Badge variant="accent" className="text-xs">
        {slot.projectedDeficitIfExcused} Short
      </Badge>
    );
  }
  return (
    <Badge variant="default" className="text-xs">
      <CheckCircle2 className="mr-1 inline h-3 w-3" aria-hidden="true" />
      Target Met
    </Badge>
  );
}

export function ExcuseSubmitConfirmDialog({
  isOpen,
  pendingData,
  forecast,
  isSubmitting,
  onConfirm,
  onCancel,
}: ExcuseSubmitConfirmDialogProps) {
  if (!pendingData) {
    return null;
  }

  const selectedSlotForecasts = (forecast?.slots ?? []).filter((slot) =>
    pendingData.services.includes(slot.slot),
  );

  const shortSelectedSlots = selectedSlotForecasts.filter(
    (slot) =>
      !slot.isMemberAlreadyExcused && (slot.deficit > 0 || slot.projectedDeficitIfExcused > 0),
  );

  const roleLabel = forecast?.roleLabel ?? 'your role';

  return (
    <Dialog isOpen={isOpen} onClose={isSubmitting ? () => {} : onCancel} size="md">
      <Dialog.Header>
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="h-5 w-5 text-primary" aria-hidden="true" />
          <Dialog.Title>Confirm Excuse Request</Dialog.Title>
        </div>
        <Dialog.Description>
          Please review your excuse details and the staffing impact before submitting.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4 py-4">
        {/* Excuse Summary */}
        <div className="rounded-xl border border-border bg-surface-subtle p-3.5 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Sunday Date</span>
            <span className="font-semibold text-text">
              {formatSundayDisplay(pendingData.request_date)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Service Slot(s)</span>
            <span className="font-semibold text-text">
              {formatServiceSlots(pendingData.services)}
            </span>
          </div>
          <div className="border-t border-border pt-2 space-y-1">
            <span className="text-xs font-medium text-muted">Reason for Absence</span>
            <p className="text-sm text-text whitespace-pre-wrap break-words">
              {pendingData.reason}
            </p>
          </div>
        </div>

        {/* Forecast Impact for Selected Slots */}
        {selectedSlotForecasts.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
              {roleLabel} Coverage Impact
            </h4>
            <div className="space-y-2">
              {selectedSlotForecasts.map((slot) => (
                <div
                  key={slot.slot}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-text">{SLOT_LABELS[slot.slot]}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {slot.isMemberAlreadyExcused
                        ? `~${slot.expectedTurnup} / ${slot.target} target`
                        : `~${slot.expectedTurnup} → ~${slot.projectedExpectedTurnupIfExcused} / ${slot.target} target`}
                    </span>
                  </div>
                  {renderConfirmSlotBadge(slot)}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Gentle Low-Coverage Reminder */}
        {shortSelectedSlots.length > 0 && (
          <AlertBanner
            variant="warning"
            title="Low coverage notice"
            description={
              <>
                <strong>{formatServiceSlots(shortSelectedSlots.map((s) => s.slot))}</strong>{' '}
                {shortSelectedSlots.length === 1 ? 'will be' : 'will be'} below target for{' '}
                {roleLabel}. Are you sure you want to proceed with filing this excuse?
              </>
            }
          />
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Go Back
        </Button>
        <Button type="button" variant="default" onClick={onConfirm} disabled={isSubmitting}>
          {isSubmitting ? 'Submitting...' : 'Confirm & Submit Excuse'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
