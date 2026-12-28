import { useState } from 'react';

import { BarChart3, Check, Clock, Copy, Users } from 'lucide-react';

import {
  Button,
  Dialog,
  ImageCanvas,
  ImageCanvasActions,
  useImageCanvasGroup,
} from '@/components/ui';
import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import { type ExcusedMemberMap, toIsoDateKey } from '@/lib/domain/hub-calendar';
import type { MemberAttendanceStats } from '@/lib/domain/members';
import { isMobileDevice } from '@/lib/infrastructure';

import {
  type ConfidenceThresholds,
  DEFAULT_CONFIDENCE_THRESHOLDS,
  DEFAULT_VOLUNTEER_TARGETS_BY_SLOT,
  type VolunteerTargetsBySlot,
  calculateAllSundayStaffingNeeds,
  groupEntriesByPrimaryRole,
} from '../utils';
import { SundayForecastSummaryShareCard } from './SundayForecastSummaryShareCard';
import { SundayScheduleShareCard } from './SundayScheduleShareCard';

type ShareScheduleItemKey = TimeSlot | 'FORECAST';

const TIME_SLOTS: { slot: TimeSlot; label: string; fileSuffix: string }[] = [
  { slot: '9AM', label: '9:00 AM', fileSuffix: '9am' },
  { slot: '12NN', label: '12:00 NN', fileSuffix: '12nn' },
  { slot: '3PM', label: '3:00 PM', fileSuffix: '3pm' },
];

const ALL_SHARE_ITEMS: ShareScheduleItemKey[] = [...TIME_SLOTS.map(({ slot }) => slot), 'FORECAST'];
const EXPORT_WIDTH_PX = 960;

function getSlotConfig(slot: TimeSlot) {
  return TIME_SLOTS.find((s) => s.slot === slot);
}

function getSlotLabel(slot: TimeSlot): string {
  return getSlotConfig(slot)?.label || slot;
}

function getItemCopyLabel(item: ShareScheduleItemKey): string {
  return item === 'FORECAST' ? 'Forecast' : getSlotLabel(item);
}

function formatScheduleDate(year: number, monthIndex: number, day: number): string {
  const date = new Date(year, monthIndex, day);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

type ShareSundayScheduleDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  monthIndex: number;
  dayNumber: number;
  entriesByTimeSlot: Record<TimeSlot, MemberScheduleEntry[]>;
  excusedMap?: ExcusedMemberMap;
  attendanceScoreMap?: Map<string, MemberAttendanceStats>;
  volunteerTargets?: VolunteerTargetsBySlot;
  confidenceThresholds?: ConfidenceThresholds;
};

export function ShareSundayScheduleDialog({
  isOpen,
  onClose,
  year,
  monthIndex,
  dayNumber,
  entriesByTimeSlot,
  excusedMap,
  attendanceScoreMap,
  volunteerTargets = DEFAULT_VOLUNTEER_TARGETS_BY_SLOT,
  confidenceThresholds = DEFAULT_CONFIDENCE_THRESHOLDS,
}: ShareSundayScheduleDialogProps) {
  const defaultItem: ShareScheduleItemKey =
    TIME_SLOTS.find((s) => (entriesByTimeSlot[s.slot]?.length || 0) > 0)?.slot || '9AM';
  const [selectedItem, setSelectedItem] = useState<ShareScheduleItemKey>(defaultItem);

  const isMobile = isMobileDevice();
  const isoDateKey = toIsoDateKey(year, monthIndex + 1, dayNumber);
  const formattedDate = formatScheduleDate(year, monthIndex, dayNumber);

  const canvases = useImageCanvasGroup<ShareScheduleItemKey>({
    getFilename: (item) =>
      item === 'FORECAST'
        ? `sunday-forecast-${isoDateKey}.jpg`
        : `sunday-schedule-${isoDateKey}-${getSlotConfig(item)?.fileSuffix ?? item}.jpg`,
    messages: {
      downloadSuccess: 'Schedule images downloaded',
      downloadError: 'Failed to download schedule images',
      shareFallbackSuccess: 'Schedule images downloaded',
      shareError: 'Failed to generate schedule images',
      copySuccess: (item) =>
        item === 'FORECAST'
          ? 'Attendance forecast image copied to clipboard'
          : `${getSlotLabel(item)} schedule image copied to clipboard`,
      copyGenerateError: (item) =>
        item === 'FORECAST'
          ? 'Failed to generate attendance forecast image'
          : `Failed to generate ${getSlotLabel(item)} schedule image`,
    },
  });

  const totalVolunteers =
    (entriesByTimeSlot['9AM']?.length || 0) +
    (entriesByTimeSlot['12NN']?.length || 0) +
    (entriesByTimeSlot['3PM']?.length || 0);

  if (!isOpen) return null;

  const forecast = calculateAllSundayStaffingNeeds(
    entriesByTimeSlot,
    excusedMap,
    isoDateKey,
    volunteerTargets,
    attendanceScoreMap,
    confidenceThresholds,
  );
  const selectedItemLabel = getItemCopyLabel(selectedItem);
  const isForecastSelected = selectedItem === 'FORECAST';
  const isForecastCopied = canvases.copiedKey === 'FORECAST';

  let forecastStatusClass = 'bg-muted/20 text-text';
  let forecastStatusLabel = 'No target';
  if (forecast.totalNeeded > 0) {
    forecastStatusClass = 'bg-accent text-text dark:text-slate-900';
    forecastStatusLabel = `${forecast.totalNeeded} short`;
  } else if (forecast.totalTarget > 0) {
    forecastStatusClass = 'bg-primary text-white';
    forecastStatusLabel = 'Target met';
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="lg">
      <Dialog.Header showCloseButton>
        <Dialog.Title>Share Sunday Schedule</Dialog.Title>
        <Dialog.Description>
          {isMobile
            ? 'Copy schedule or forecast images to clipboard, or share graphics for all Sunday services'
            : 'Copy schedule or forecast images to clipboard, or download high-resolution graphics'}
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body>
        <div className="space-y-4">
          {/* Summary Card */}
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Schedule Date
                </span>
                <h3 className="text-base font-bold text-text">{formattedDate}</h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
                <Users className="h-4 w-4" />
                {totalVolunteers} Total Volunteer{totalVolunteers === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Service & Forecast Breakdown */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted px-0.5">
              Service Breakdown
            </span>
            <div className="divide-y divide-border rounded-xl border border-border bg-surface overflow-hidden">
              {TIME_SLOTS.map(({ slot, label }) => {
                const entries = entriesByTimeSlot[slot] || [];
                const roleSections = groupEntriesByPrimaryRole(entries);
                const isSelected = selectedItem === slot;
                const isCopied = canvases.copiedKey === slot;

                return (
                  <div
                    key={slot}
                    onClick={() => setSelectedItem(slot)}
                    className={`flex items-center justify-between p-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-primary/5' : 'hover:bg-surface-hover/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          isSelected
                            ? 'bg-primary text-white shadow-sm'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        <Clock className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-text">{label} Service</span>
                          {isSelected && (
                            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              Selected
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted">
                          {entries.length === 0
                            ? 'No volunteers scheduled'
                            : `${roleSections.length} role group${roleSections.length === 1 ? '' : 's'}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-muted/20 px-2.5 py-0.5 text-xs font-semibold text-text">
                        {entries.length} volunteer{entries.length === 1 ? '' : 's'}
                      </span>
                      {!isMobile && (
                        <Button
                          type="button"
                          size="sm"
                          variant={isCopied ? 'secondary' : 'outline'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItem(slot);
                            void canvases.copy(slot);
                          }}
                          disabled={canvases.isGenerating}
                          className="h-8 text-xs font-medium"
                          title={`Copy ${label} image to clipboard`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="mr-1 h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Forecast Data Item */}
              <div
                onClick={() => setSelectedItem('FORECAST')}
                className={`flex items-center justify-between p-3.5 transition-colors cursor-pointer ${
                  isForecastSelected ? 'bg-primary/5' : 'hover:bg-surface-hover/70'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      isForecastSelected
                        ? 'bg-primary text-white shadow-sm'
                        : 'bg-primary/10 text-primary'
                    }`}
                  >
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-text">Attendance Forecast</span>
                      {isForecastSelected && (
                        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          Selected
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted">
                      {forecast.totalTarget > 0
                        ? `Target: ${forecast.totalTarget} • Expected: ~${forecast.totalExpectedTurnup}`
                        : 'No targets configured'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${forecastStatusClass}`}
                  >
                    {forecastStatusLabel}
                  </span>
                  {!isMobile && (
                    <Button
                      type="button"
                      size="sm"
                      variant={isForecastCopied ? 'secondary' : 'outline'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItem('FORECAST');
                        void canvases.copy('FORECAST');
                      }}
                      disabled={canvases.isGenerating}
                      className="h-8 text-xs font-medium"
                      title="Copy attendance forecast image to clipboard"
                    >
                      {isForecastCopied ? (
                        <>
                          <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="mr-1 h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted">
            {isMobile
              ? 'Tap an item to select it for copying, or tap Share to share all service schedules and forecast.'
              : 'Click any item to select it, or use the Copy buttons to paste directly into Slack or messaging apps.'}
          </p>

          {/* Offscreen mounted canvases for multi-export */}
          {TIME_SLOTS.map(({ slot, label }) => (
            <ImageCanvas
              key={slot}
              canvasRef={canvases.getRef(slot)}
              hidden
              width={EXPORT_WIDTH_PX}
            >
              <SundayScheduleShareCard
                slot={slot}
                slotLabel={label}
                formattedDate={formattedDate}
                isoDateKey={isoDateKey}
                entries={entriesByTimeSlot[slot] || []}
                excusedMap={excusedMap}
              />
            </ImageCanvas>
          ))}
          <ImageCanvas canvasRef={canvases.getRef('FORECAST')} hidden width={EXPORT_WIDTH_PX}>
            <SundayForecastSummaryShareCard
              formattedDate={formattedDate}
              isoDateKey={isoDateKey}
              forecast={forecast}
            />
          </ImageCanvas>
        </div>
      </Dialog.Body>

      <Dialog.Footer className="w-full flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
        <Button
          variant="primaryOutline"
          onClick={onClose}
          disabled={canvases.isGenerating}
          className="w-full sm:w-auto"
        >
          Cancel
        </Button>
        {isMobile ? (
          <ImageCanvasActions
            controller={{
              isGenerating: canvases.isGenerating,
              copied: canvases.copiedKey === selectedItem,
              copy: () => canvases.copy(selectedItem),
              share: () => canvases.share(ALL_SHARE_ITEMS),
            }}
            actions={['copy', 'share']}
            labels={{
              copy: `Copy ${selectedItemLabel} Image`,
              copied: `Copied ${selectedItemLabel}`,
              share: 'Share',
            }}
            buttonClassName="w-full sm:w-auto"
          />
        ) : (
          <ImageCanvasActions
            controller={{
              isGenerating: canvases.isGenerating,
              download: () => canvases.download(ALL_SHARE_ITEMS),
            }}
            actions={['download']}
            labels={{ download: 'Download All' }}
            buttonClassName="w-full sm:w-auto"
          >
            <Button
              onClick={() => canvases.copy(selectedItem)}
              disabled={canvases.isGenerating}
              className="w-full sm:w-auto"
            >
              {canvases.copiedKey === selectedItem ? (
                <>
                  <Check className="mr-2 h-4 w-4 text-emerald-300" />
                  Copied {selectedItemLabel}
                </>
              ) : (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  {canvases.isGenerating ? 'Copying...' : `Copy ${selectedItemLabel} Image`}
                </>
              )}
            </Button>
          </ImageCanvasActions>
        )}
      </Dialog.Footer>
    </Dialog>
  );
}
