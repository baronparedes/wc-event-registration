import { useMemo, useState } from 'react';

import { Minus, Plus, RotateCw, Users } from 'lucide-react';

import { AlertBanner, Badge, Button, Dialog, Spinner } from '@/components/ui';
import { useRecommendStandInQuery } from '@/hooks/domain/hub-calendar';
import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import { useDebounce } from '@/hooks/utils';
import {
  type ExcusedMemberMap,
  type RecommendStandInPayload,
  findStandInCandidates,
} from '@/lib/domain/hub-calendar';
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';

import {
  type ConfidenceThresholds,
  DEFAULT_CONFIDENCE_THRESHOLDS,
} from '../utils/hubCalendarForecastUtils';
import { StandInCandidateList } from './stand-in-recommender/StandInCandidateList';
import { StandInOutreachPanel } from './stand-in-recommender/StandInOutreachPanel';
import { formatDisplayDate, formatServiceSlot } from './stand-in-recommender/standInUtils';

export interface StandInRecommenderModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetDate: string; // YYYY-MM-DD
  timeSlot: TimeSlot;
  role: string;
  neededCount?: number;
  excusedMember?: AdminMember | null;
  allMembers: AdminMember[];
  scheduleEntries: MemberScheduleEntry[];
  excusedMap?: ExcusedMemberMap;
  attendanceScoreMap?: Map<string, MemberAttendanceStats>;
  thresholds?: ConfidenceThresholds;
}

export function StandInRecommenderModal({
  isOpen,
  onClose,
  targetDate,
  timeSlot,
  role,
  neededCount = 1,
  excusedMember,
  allMembers,
  scheduleEntries,
  excusedMap,
  attendanceScoreMap,
  thresholds = DEFAULT_CONFIDENCE_THRESHOLDS,
}: StandInRecommenderModalProps) {
  const [customCount, setCustomCount] = useState<number | null>(null);
  const [selectedCandidateIdsOverride, setSelectedCandidateIdsOverride] =
    useState<Set<string> | null>(null);

  const defaultCount = Math.max(1, Math.min(15, neededCount || (excusedMember ? 1 : 3)));
  const requestedCount = customCount ?? defaultCount;
  const debouncedRequestedCount = useDebounce(requestedCount, 400);

  // 1. Evaluate candidate pool on modal open / parameter changes
  const { candidates, tokenToMemberMap } = useMemo(() => {
    if (!isOpen || !role || !targetDate) {
      return { candidates: [], tokenToMemberMap: new Map<string, AdminMember>() };
    }
    return findStandInCandidates({
      targetRole: role,
      targetDate,
      targetSlot: timeSlot,
      allMembers,
      scheduleEntries,
      excusedMap,
      attendanceScoreMap,
      excludeMemberId: excusedMember?.id,
      maxCandidates: Math.max(20, requestedCount * 2),
    });
  }, [
    isOpen,
    role,
    targetDate,
    timeSlot,
    allMembers,
    scheduleEntries,
    excusedMap,
    attendanceScoreMap,
    excusedMember?.id,
    requestedCount,
  ]);

  // 2. Build stable query payload for recommendation evaluation with debounced neededCount
  const queryPayload: RecommendStandInPayload | null = useMemo(() => {
    if (!isOpen || !role || !targetDate || candidates.length === 0) {
      return null;
    }
    return {
      targetDate,
      timeSlot,
      role,
      neededCount: debouncedRequestedCount,
      excusedMemberToken: excusedMember ? `MEM_${excusedMember.id.slice(0, 6)}` : undefined,
      candidates,
    };
  }, [isOpen, role, targetDate, candidates, timeSlot, debouncedRequestedCount, excusedMember]);

  // 3. React Query caching (10 min stale time, immediate modal reopening cache, manual refresh)
  const {
    data: recommendationData = null,
    isFetching,
    isError,
    error,
    refetch,
  } = useRecommendStandInQuery(queryPayload, {
    enabled: isOpen && candidates.length > 0,
  });

  // 4. Derived candidate selection state (defaults to top requestedCount during render)
  const selectedCandidateIds = useMemo(() => {
    if (selectedCandidateIdsOverride !== null) {
      return selectedCandidateIdsOverride;
    }
    if (!recommendationData || recommendationData.recommendations.length === 0) {
      return new Set<string>();
    }
    const defaultSelected = new Set<string>();
    const limit = Math.min(requestedCount, recommendationData.recommendations.length);
    for (let i = 0; i < limit; i++) {
      const token = recommendationData.recommendations[i].candidateToken;
      const mem = tokenToMemberMap.get(token);
      if (mem) defaultSelected.add(mem.id);
    }
    return defaultSelected;
  }, [selectedCandidateIdsOverride, recommendationData, requestedCount, tokenToMemberMap]);

  // Selected candidate objects in order of appearance
  const selectedMembers = useMemo(() => {
    if (!recommendationData) return [];
    const memberMap = new Map(allMembers.map((m) => [m.id, m]));
    const list: AdminMember[] = [];
    for (const rec of recommendationData.recommendations) {
      const mem = tokenToMemberMap.get(rec.candidateToken);
      if (mem && selectedCandidateIds.has(mem.id)) {
        list.push(mem);
      }
    }
    for (const id of selectedCandidateIds) {
      if (!list.some((m) => m.id === id)) {
        const mem = memberMap.get(id);
        if (mem) list.push(mem);
      }
    }
    return list;
  }, [recommendationData, allMembers, selectedCandidateIds, tokenToMemberMap]);

  const handleToggleCandidate = (memberId: string) => {
    const next = new Set(selectedCandidateIds);
    if (next.has(memberId)) {
      next.delete(memberId);
    } else {
      next.add(memberId);
    }
    setSelectedCandidateIdsOverride(next);
  };

  const handleSelectAll = () => {
    if (!recommendationData) return;
    const all = new Set<string>();
    recommendationData.recommendations.forEach((r) => {
      const mem = tokenToMemberMap.get(r.candidateToken);
      if (mem) all.add(mem.id);
    });
    setSelectedCandidateIdsOverride(all);
  };

  const handleSelectTopN = (n: number) => {
    if (!recommendationData) return;
    const top = new Set<string>();
    recommendationData.recommendations.slice(0, n).forEach((r) => {
      const mem = tokenToMemberMap.get(r.candidateToken);
      if (mem) top.add(mem.id);
    });
    setSelectedCandidateIdsOverride(top);
  };

  const handleDeselectAll = () => {
    setSelectedCandidateIdsOverride(new Set());
  };

  const handleReevaluate = (count: number) => {
    setCustomCount(count);
    setSelectedCandidateIdsOverride(null);
  };

  const handleRefresh = () => {
    setSelectedCandidateIdsOverride(null);
    void refetch();
  };

  const handleClose = () => {
    setCustomCount(null);
    setSelectedCandidateIdsOverride(null);
    onClose();
  };

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} size="2xl">
      {/* Header */}
      <Dialog.Header showCloseButton onClose={handleClose}>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <Dialog.Title>Walk-in Recommendations</Dialog.Title>
            <Dialog.Description>
              Recommended substitute volunteers based on attendance reliability and schedule
              availability
            </Dialog.Description>
          </div>
        </div>
      </Dialog.Header>

      {/* Context info bar & Needed Stepper */}
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border bg-background/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{formatDisplayDate(targetDate)}</Badge>
          <Badge variant="outline">{formatServiceSlot(timeSlot)}</Badge>
          <Badge variant="accent">{role}</Badge>
          {excusedMember && (
            <span className="text-xs text-muted">
              For regular volunteer:{' '}
              <strong className="font-semibold text-text">{excusedMember.full_name}</strong>
            </span>
          )}
        </div>

        {/* Stepper & Refresh */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-muted">Needed:</span>
            <div className="flex items-center rounded-lg border border-border bg-surface p-0.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => handleReevaluate(Math.max(1, requestedCount - 1))}
                disabled={requestedCount <= 1}
                className="h-6 w-6 p-0 text-muted hover:text-text"
                title="Decrease needed walk-ins"
                aria-label="Decrease needed walk-ins"
              >
                <Minus className="h-3 w-3" />
              </Button>
              <span className="min-w-6 text-center text-xs font-bold tabular-nums text-text">
                {requestedCount}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => handleReevaluate(Math.min(15, requestedCount + 1))}
                disabled={requestedCount >= 15}
                className="h-6 w-6 p-0 text-muted hover:text-text"
                title="Increase needed walk-ins"
                aria-label="Increase needed walk-ins"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={handleRefresh}
            disabled={isFetching || candidates.length === 0}
            className="h-7 px-2 text-xs text-muted hover:text-text gap-1"
            title="Refresh recommendations"
            aria-label="Refresh recommendations"
          >
            <RotateCw
              className={`h-3 w-3 ${
                isFetching || requestedCount !== debouncedRequestedCount
                  ? 'animate-spin text-primary'
                  : ''
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Content Area */}
      <Dialog.Body scrollable className="space-y-6">
        {(() => {
          if (candidates.length === 0) {
            return (
              <div className="py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted/20 text-muted mb-3">
                  <Users className="h-6 w-6" />
                </div>
                <h4 className="text-sm font-semibold text-text">No Eligible Walk-ins Found</h4>
                <p className="text-xs text-muted max-w-md mx-auto mt-1">
                  There are currently no active volunteers with the primary role of &ldquo;{role}
                  &rdquo; who have a clean schedule and solid attendance rating for this service
                  slot.
                </p>
                <div className="mt-5">
                  <Button type="button" variant="secondary" onClick={handleClose}>
                    Close
                  </Button>
                </div>
              </div>
            );
          }

          if (isFetching && !recommendationData) {
            return (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <Spinner size="lg" className="text-primary" />
                <div>
                  <p className="text-sm font-semibold text-text">
                    Evaluating {candidates.length} candidate{candidates.length === 1 ? '' : 's'} for{' '}
                    {requestedCount} walk-in spot{requestedCount === 1 ? '' : 's'}...
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    Analyzing attendance fidelity, slot preferences, and drafting invites
                  </p>
                </div>
              </div>
            );
          }

          if (isError && !recommendationData) {
            return (
              <div className="space-y-4">
                <AlertBanner
                  variant="error"
                  title="Evaluation Failed"
                  description={
                    error?.message || 'Failed to generate walk-in recommendation. Please try again.'
                  }
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={handleClose}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={() => void refetch()}>
                    Retry Evaluation
                  </Button>
                </div>
              </div>
            );
          }

          if (!recommendationData) {
            return null;
          }

          return (
            <div className="space-y-6">
              <StandInCandidateList
                recommendations={recommendationData.recommendations}
                tokenToMemberMap={tokenToMemberMap}
                selectedCandidateIds={selectedCandidateIds}
                requestedCount={requestedCount}
                targetDate={targetDate}
                timeSlot={timeSlot}
                excusedMember={excusedMember}
                excusedMap={excusedMap}
                attendanceScoreMap={attendanceScoreMap}
                thresholds={thresholds}
                onToggleCandidate={handleToggleCandidate}
                onSelectAll={handleSelectAll}
                onSelectTopN={handleSelectTopN}
                onDeselectAll={handleDeselectAll}
              />

              <StandInOutreachPanel
                recommendationData={recommendationData}
                selectedMembers={selectedMembers}
                targetDate={targetDate}
                timeSlot={timeSlot}
                role={role}
              />
            </div>
          );
        })()}
      </Dialog.Body>

      {/* Footer */}
      <Dialog.Footer>
        <Button type="button" variant="secondary" onClick={handleClose}>
          Done
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
