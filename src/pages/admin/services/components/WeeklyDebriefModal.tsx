import { useMemo, useState } from 'react';

import { format, parseISO } from 'date-fns';
import {
  Bell,
  Check,
  Clock,
  Copy,
  FileText,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { AiBrandIcon, Badge, Button, Dialog, EmptyState, LoadingState } from '@/components/ui';
import {
  useServiceWeeklyBriefByDateQuery,
  useTriggerWeeklyDebriefMutation,
} from '@/hooks/domain/services';

export interface WeeklyDebriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSunday: string;
}

function getDebriefSkippedMessage(
  result: { skipped?: boolean; message?: string } | null | undefined,
): string | null {
  if (!result?.skipped) return null;
  return (
    result.message || 'No attendance data recorded for this Sunday. Debrief generation was skipped.'
  );
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function WeeklyDebriefModal({ isOpen, onClose, selectedSunday }: WeeklyDebriefModalProps) {
  const [copied, setCopied] = useState(false);
  const [notifyOic, setNotifyOic] = useState(true);

  const { data: brief, isLoading: isBriefLoading } =
    useServiceWeeklyBriefByDateQuery(selectedSunday);
  const { mutateAsync: triggerDebrief, isPending: isGenerating } =
    useTriggerWeeklyDebriefMutation();

  const formattedSunday = useMemo(() => {
    if (!selectedSunday) return '';
    try {
      return format(parseISO(selectedSunday), 'EEEE, MMMM d, yyyy');
    } catch {
      return selectedSunday;
    }
  }, [selectedSunday]);

  const handleCopy = async () => {
    if (!brief) return;
    const uniqueVolunteersVal =
      brief.unique_volunteers ??
      ((brief.metrics_snapshot as Record<string, unknown> | undefined)?.uniqueVolunteers as
        | number
        | undefined);
    const uniqueLine =
      uniqueVolunteersVal !== undefined ? ` | Unique Volunteers: ${uniqueVolunteersVal}` : '';

    const fullText = `CCF Welcome Center — Sunday Executive Debrief (${brief.sunday_date})
Turn-up Rate: ${brief.turnup_rate}% | Peak: ${brief.peak_slot}${uniqueLine}
Present: ${brief.total_present} / ${brief.total_committed} | Walk-ins: +${brief.total_walk_ins}

${brief.summary}

Highlights:
${brief.key_highlights.map((h) => `• ${h}`).join('\n')}`;

    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      toast.success('Executive debrief copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleGenerate = async () => {
    const successMessage = brief
      ? 'Debrief regenerated and saved successfully'
      : 'Debrief generated successfully and dispatched to OIC role';

    try {
      const result = await triggerDebrief({
        sunday_date: selectedSunday,
        force: true,
        notify: notifyOic,
      });

      const skippedMessage = getDebriefSkippedMessage(result);
      if (skippedMessage) {
        toast.warning(skippedMessage);
        return;
      }

      toast.success(successMessage);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to generate Sunday debrief. Please try again.'));
    }
  };

  const paragraphs = brief?.summary ? brief.summary.split(/\n\s*\n/).filter(Boolean) : [];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="4xl">
      <Dialog.Header>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between w-full pr-6">
          <div className="flex items-center gap-2">
            <div>
              <h2 className="text-lg font-semibold text-text">Sunday Executive Debrief</h2>
              <p className="text-xs text-muted">Executive briefing powered by Hub AI</p>
            </div>
          </div>
          {formattedSunday && (
            <Badge variant="outline" className="text-xs font-medium self-start sm:self-auto">
              {formattedSunday}
            </Badge>
          )}
        </div>
      </Dialog.Header>

      <Dialog.Body className="mt-4 flex flex-col gap-4 min-w-0 max-w-full">
        {(() => {
          if (isBriefLoading) {
            return (
              <div className="py-12">
                <LoadingState message="Loading debrief..." />
              </div>
            );
          }

          if (!brief) {
            return (
              <div className="py-8">
                <EmptyState
                  icon={<AiBrandIcon className="h-8 w-8 text-primary" />}
                  title="No Debrief Generated"
                  description={`An executive debrief has not been created yet for ${formattedSunday || 'the selected Sunday'}. You can synthesize service statistics now using Hub AI.`}
                  action={
                    <Button
                      onClick={handleGenerate}
                      disabled={isGenerating}
                      className="mt-2 inline-flex items-center gap-2"
                    >
                      {isGenerating ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          <span>Generating Debrief...</span>
                        </>
                      ) : (
                        <>
                          <AiBrandIcon className="h-4 w-4" />
                          <span>Generate with Hub AI</span>
                        </>
                      )}
                    </Button>
                  }
                />
              </div>
            );
          }

          let turnupBadgeVariant: 'accent' | 'default' | 'destructive' = 'destructive';
          let turnupBadgeLabel = 'Deficit';
          if (brief.turnup_rate >= 90) {
            turnupBadgeVariant = 'accent';
            turnupBadgeLabel = 'Optimal';
          } else if (brief.turnup_rate >= 75) {
            turnupBadgeVariant = 'default';
            turnupBadgeLabel = 'Stable';
          }

          return (
            <div className="flex flex-col gap-5">
              {/* Summary Metrics Banner */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-5">
                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
                    <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Turn-up Rate</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1.5 min-w-0 flex-wrap">
                    <span className="text-xl sm:text-2xl font-bold text-text tabular-nums">
                      {brief.turnup_rate}%
                    </span>
                    <Badge
                      variant={turnupBadgeVariant}
                      className="text-[10px] px-1.5 py-0 shrink-0"
                    >
                      {turnupBadgeLabel}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Peak Slot</span>
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-text truncate">
                    {brief.peak_slot}
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate" title="Unique Volunteers">
                      Unique Volunteers
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-text tabular-nums">
                    {brief.unique_volunteers ??
                      ((brief.metrics_snapshot as Record<string, unknown> | undefined)
                        ?.uniqueVolunteers as number | undefined) ??
                      '—'}
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate" title="Present / Committed">
                      Present / Committed
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-text tabular-nums whitespace-nowrap">
                    {brief.total_present}{' '}
                    <span className="text-xs sm:text-sm font-normal text-muted">
                      / {brief.total_committed}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-3 min-w-0 col-span-2 md:col-span-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Walk-ins</span>
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold text-text tabular-nums">
                    +{brief.total_walk_ins}
                  </div>
                </div>
              </div>

              {/* Key Highlights Tags */}
              {brief.key_highlights && brief.key_highlights.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                    Executive Highlights
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {brief.key_highlights.map((highlight) => (
                      <div
                        key={highlight}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-text"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        {highlight}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Debrief 3 Paragraphs */}
              <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <span className="text-xs font-medium text-muted">
                    Sunday, {format(parseISO(brief.sunday_date), 'MMMM d, yyyy')}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Brief</span>
                      </>
                    )}
                  </Button>
                </div>

                <div className="mt-4 space-y-4">
                  {paragraphs.length > 0 ? (
                    paragraphs.map((para, idx) => (
                      <p key={idx} className="text-sm leading-relaxed text-text">
                        {para}
                      </p>
                    ))
                  ) : (
                    <p className="text-sm leading-relaxed text-text whitespace-pre-line">
                      {brief.summary}
                    </p>
                  )}
                </div>
              </div>

              {/* Footer Status */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-muted gap-2 pt-1">
                <div>
                  Updated:{' '}
                  {format(parseISO(brief.updated_at || brief.created_at), 'MMM d, yyyy h:mm a')}
                </div>
                <div className="flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5 text-primary" />
                  <span>Automated notification broadcast delivered to role: OIC</span>
                </div>
              </div>
            </div>
          );
        })()}
      </Dialog.Body>

      <Dialog.Footer>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-xs text-muted select-none">
            <input
              type="checkbox"
              checked={notifyOic}
              onChange={(e) => setNotifyOic(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <span>Broadcast notification to role OIC on generation</span>
          </label>

          <div className="flex items-center gap-2 justify-end">
            {brief && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{isGenerating ? 'Regenerating...' : 'Regenerate Debrief'}</span>
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </Dialog.Footer>
    </Dialog>
  );
}
