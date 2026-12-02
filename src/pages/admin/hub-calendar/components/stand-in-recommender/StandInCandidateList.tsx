import { UserCheck } from 'lucide-react';

import { Badge, Button } from '@/components/ui';
import type { TimeSlot } from '@/hooks/domain/members';
import {
  type ExcusedMemberMap,
  type RecommendStandInResponse,
  formatRecommendationReasoning,
} from '@/lib/domain/hub-calendar';
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';
import {
  type ConfidenceThresholds,
  getMemberConfidenceTier,
} from '@/pages/admin/hub-calendar/utils/hubCalendarForecastUtils';

import { ServiceScheduleAvatar } from '../ServiceScheduleAvatar';

export interface StandInCandidateListProps {
  recommendations: RecommendStandInResponse['recommendations'];
  tokenToMemberMap: Map<string, AdminMember>;
  selectedCandidateIds: Set<string>;
  requestedCount: number;
  targetDate: string;
  timeSlot: TimeSlot;
  excusedMember?: AdminMember | null;
  excusedMap?: ExcusedMemberMap;
  attendanceScoreMap?: Map<string, MemberAttendanceStats>;
  thresholds: ConfidenceThresholds;
  onToggleCandidate: (memberId: string) => void;
  onSelectAll: () => void;
  onSelectTopN: (n: number) => void;
  onDeselectAll: () => void;
}

export function StandInCandidateList({
  recommendations,
  tokenToMemberMap,
  selectedCandidateIds,
  requestedCount,
  targetDate,
  timeSlot,
  excusedMember,
  excusedMap,
  attendanceScoreMap,
  thresholds,
  onToggleCandidate,
  onSelectAll,
  onSelectTopN,
  onDeselectAll,
}: StandInCandidateListProps) {
  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-text">
            Recommended Walk-ins ({recommendations.length})
          </span>
          <Badge variant={selectedCandidateIds.size > 0 ? 'accent' : 'outline'}>
            {selectedCandidateIds.size} Selected
          </Badge>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onSelectAll}
            className="h-auto p-0 text-primary hover:underline font-medium text-[11px]"
          >
            Select All
          </Button>
          <span className="text-border">•</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onSelectTopN(requestedCount)}
            className="h-auto p-0 text-primary hover:underline font-medium text-[11px]"
          >
            Select Top {Math.min(requestedCount, recommendations.length)}
          </Button>
          {selectedCandidateIds.size > 0 && (
            <>
              <span className="text-border">•</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onDeselectAll}
                className="h-auto p-0 text-muted hover:text-text text-[11px]"
              >
                Clear
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {recommendations.map((rec) => {
          const member = tokenToMemberMap.get(rec.candidateToken);
          if (!member) return null;

          const isSelected = selectedCandidateIds.has(member.id);
          const stats = attendanceScoreMap?.get(member.id);
          const rawTurnupRate = stats?.turnupRate;
          const turnupPercent =
            rawTurnupRate !== undefined
              ? Math.round(rawTurnupRate <= 1 ? rawTurnupRate * 100 : rawTurnupRate)
              : null;
          const tier = getMemberConfidenceTier(
            member,
            targetDate,
            timeSlot,
            excusedMap,
            attendanceScoreMap,
            thresholds,
          );
          const formattedReasoning = formatRecommendationReasoning({
            reasoning: rec.reasoning,
            candidateMember: member,
            tokenToMemberMap,
            excusedMember,
            excusedMemberToken: excusedMember ? `MEM_${excusedMember.id.slice(0, 6)}` : undefined,
          });

          let tierBadgeVariant: 'default' | 'secondary' | 'outline' = 'outline';
          if (tier === 'solid') {
            tierBadgeVariant = 'default';
          } else if (tier === 'moderate') {
            tierBadgeVariant = 'secondary';
          }

          return (
            <button
              type="button"
              key={member.id}
              onClick={() => onToggleCandidate(member.id)}
              className={`w-full text-left flex items-start justify-between gap-3 rounded-xl border p-3.5 transition cursor-pointer ${
                isSelected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                  : 'border-border bg-surface hover:bg-surface-hover/60'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleCandidate(member.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 h-4 w-4 cursor-pointer rounded border-border text-primary focus:ring-primary/30"
                  aria-label={`Select ${member.full_name}`}
                />

                <ServiceScheduleAvatar
                  size="md"
                  name={member.full_name}
                  avatarObjectKey={member.avatar_object_key}
                  turnupRate={stats?.turnupRate}
                  thresholds={thresholds}
                  className="shrink-0 mt-0.5"
                />

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-text truncate">
                      {member.full_name}
                    </span>
                    {rec.rank === 1 && (
                      <Badge variant="accent" className="text-xs px-2.5 py-0.5 font-semibold">
                        Top Match
                      </Badge>
                    )}
                    <Badge
                      variant={tierBadgeVariant}
                      className="text-xs px-2.5 py-0.5 font-semibold"
                    >
                      {turnupPercent !== null ? `${turnupPercent}% turnup` : 'Reliable'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    {member.member_id} • {member.phone || 'No phone'}
                  </p>
                  <p className="text-xs text-primary/90 mt-1.5 italic leading-relaxed">
                    &ldquo;{formattedReasoning}&rdquo;
                  </p>
                </div>
              </div>

              <div className="shrink-0 mt-0.5">
                {isSelected ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    <UserCheck className="h-4 w-4" /> Selected
                  </span>
                ) : (
                  <span className="text-xs text-muted hover:text-text">Select</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
