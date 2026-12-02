import { Badge } from '@/components/ui';
import {
  type ExcusedMemberMap,
  type MilestoneEntry,
  getMemberExcusedDetails,
} from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';

import { MilestoneAvatar } from '../MilestoneAvatar';
import { MilestoneBadge } from '../MilestoneBadge';

type DateMilestonesSectionProps = {
  selectedMilestones: MilestoneEntry[];
  isoDateKey: string;
  excusedMap?: ExcusedMemberMap;
  onSelectMember: (member: AdminMember) => void;
};

export function DateMilestonesSection({
  selectedMilestones,
  isoDateKey,
  excusedMap,
  onSelectMember,
}: DateMilestonesSectionProps) {
  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3 mb-4 gap-2">
        <div>
          <h3 className="font-heading text-lg font-semibold text-text">
            Birthdays &amp; Wedding Anniversaries
          </h3>
          <p className="text-xs text-muted">Member milestones celebrated on this day</p>
        </div>
        {selectedMilestones.length > 0 && (
          <div className="flex items-center gap-2 justify-end">
            <Badge variant="outline" className="text-xs">
              {selectedMilestones.length} milestone
              {selectedMilestones.length === 1 ? '' : 's'}
            </Badge>
          </div>
        )}
      </div>

      {selectedMilestones.length === 0 ? (
        <p className="py-3 text-sm text-muted">
          No birthdays or wedding anniversaries on this date.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {selectedMilestones.map((milestone) => {
            const excused = getMemberExcusedDetails(excusedMap, isoDateKey, milestone.member);

            return (
              <button
                type="button"
                key={milestone.id}
                onClick={() => onSelectMember(milestone.member)}
                className="flex w-full text-left items-center gap-3 rounded-xl border border-border p-3 hover:bg-primary/5 hover:border-primary/30 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <MilestoneAvatar
                  size="md"
                  name={milestone.member.full_name}
                  avatarObjectKey={milestone.member.avatar_object_key}
                  type={milestone.type}
                  excused={excused.isExcused}
                  excusedStatus={excused.status}
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-text">
                      {milestone.member.full_name}
                    </p>
                    <MilestoneBadge type={milestone.type} />
                  </div>
                  <p className="mt-1 truncate text-xs text-muted">
                    {milestone.member.member_id} • {milestone.member.nickname || 'No nickname'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
