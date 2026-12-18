import {
  Badge,
  FormSelectField,
  SearchInputField,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import { type ExcusedMemberMap, getMemberExcusedDetails } from '@/lib/domain/hub-calendar';
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';
import {
  type ConfidenceThresholds,
  type ConfidenceTier,
  ORDERED_STANDARD_ROLES,
  calculateAllSundayConfidenceForecast,
  calculateSlotConfidenceForecast,
  getConfidenceTierLabel,
  getMemberConfidenceTier,
  getMemberConfidenceTooltip,
  isMemberInactiveWithoutAttendance,
  normalizeStaffingRole,
} from '@/pages/admin/hub-calendar/utils';

import { ServiceScheduleAvatar } from '../ServiceScheduleAvatar';
import { SlotConfidenceForecastBanner } from '../SlotConfidenceForecastBanner';

const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  '9AM': '9:00 AM',
  '12NN': '12:00 NN',
  '3PM': '3:00 PM',
};

function getEmptyDirectoryMessage(
  searchQuery: string,
  effectiveConfidence: ConfidenceTier | null,
  selectedRole: string | null,
): string {
  if (searchQuery) {
    return 'No members match your search criteria.';
  }
  if (effectiveConfidence && selectedRole) {
    return `No ${getConfidenceTierLabel(effectiveConfidence).toLowerCase()} volunteers found for role "${selectedRole}".`;
  }
  if (effectiveConfidence) {
    return `No ${getConfidenceTierLabel(effectiveConfidence).toLowerCase()} volunteers for this service.`;
  }
  if (selectedRole) {
    return `No members found for role "${selectedRole}".`;
  }
  return 'No members match the selected filters.';
}

type ServiceMemberDirectoryProps = {
  slot: TimeSlot | 'ALL';
  isoDateKey: string;
  selectedEntries: MemberScheduleEntry[];
  entriesByTimeSlot: Record<TimeSlot, MemberScheduleEntry[]>;
  excusedMap?: ExcusedMemberMap;
  attendanceScoreMap?: Map<string, MemberAttendanceStats>;
  confidenceThresholds: ConfidenceThresholds;
  effectiveConfidence: ConfidenceTier | null;
  selectedRole: string | null;
  searchQuery: string;
  onConfidenceChange: (tier: ConfidenceTier | null) => void;
  onRoleChange: (role: string | null) => void;
  onSearchQueryChange: (query: string) => void;
  onSelectMember: (member: AdminMember) => void;
};

export function ServiceMemberDirectory({
  slot,
  isoDateKey,
  selectedEntries,
  entriesByTimeSlot,
  excusedMap,
  attendanceScoreMap,
  confidenceThresholds,
  effectiveConfidence,
  selectedRole,
  searchQuery,
  onConfidenceChange,
  onRoleChange,
  onSearchQueryChange,
  onSelectMember,
}: ServiceMemberDirectoryProps) {
  const entries = slot === 'ALL' ? selectedEntries : entriesByTimeSlot[slot];
  if (entries.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted">
        {slot === 'ALL'
          ? 'No members scheduled for this Sunday.'
          : 'No members scheduled for this service.'}
      </p>
    );
  }

  const targetSlot = slot === 'ALL' ? undefined : slot;

  const uniqueRoles = Array.from(
    new Set(
      entries
        .map((e) => (e.member.role ? normalizeStaffingRole(e.member.role) : null))
        .filter((role): role is string => Boolean(role)),
    ),
  ).sort((a, b) => {
    const idxA = ORDERED_STANDARD_ROLES.indexOf(a as (typeof ORDERED_STANDARD_ROLES)[number]);
    const idxB = ORDERED_STANDARD_ROLES.indexOf(b as (typeof ORDERED_STANDARD_ROLES)[number]);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  const filteredByConfidence =
    effectiveConfidence === null
      ? entries
      : entries.filter(
          (e) =>
            getMemberConfidenceTier(
              e.member,
              isoDateKey,
              targetSlot,
              excusedMap,
              attendanceScoreMap,
              confidenceThresholds,
            ) === effectiveConfidence,
        );

  const filteredByRole =
    selectedRole === null
      ? filteredByConfidence
      : filteredByConfidence.filter(
          (e) => Boolean(e.member.role) && normalizeStaffingRole(e.member.role) === selectedRole,
        );

  const query = searchQuery.trim().toLowerCase();
  const filteredEntries = query
    ? filteredByRole.filter(
        (e) =>
          (e.member.first_name && e.member.first_name.toLowerCase().includes(query)) ||
          (e.member.last_name && e.member.last_name.toLowerCase().includes(query)) ||
          (e.member.nickname && e.member.nickname.toLowerCase().includes(query)),
      )
    : filteredByRole;

  const forecast =
    slot === 'ALL'
      ? calculateAllSundayConfidenceForecast(
          entriesByTimeSlot,
          excusedMap,
          isoDateKey,
          attendanceScoreMap,
          confidenceThresholds,
        )
      : calculateSlotConfidenceForecast(
          entries,
          excusedMap,
          isoDateKey,
          targetSlot,
          attendanceScoreMap,
          confidenceThresholds,
        );

  const hasActiveFilters =
    effectiveConfidence !== null || selectedRole !== null || searchQuery.trim() !== '';

  return (
    <div className="flex flex-col gap-4">
      <SlotConfidenceForecastBanner
        forecast={forecast}
        selectedTier={effectiveConfidence}
        onSelectTier={onConfidenceChange}
      />

      <SearchInputField
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        onClear={() => onSearchQueryChange('')}
        placeholder="Search by name or nickname..."
      />

      {/* Mobile Filter Dropdowns */}
      <div className="flex flex-col gap-3 sm:hidden">
        <FormSelectField
          id="mobile-tier-filter"
          label="Reliability Tier"
          value={effectiveConfidence ?? 'all'}
          onChange={(val) => onConfidenceChange(val === 'all' ? null : (val as ConfidenceTier))}
          options={[
            { value: 'all', label: 'All Tiers' },
            { value: 'solid', label: 'Regular' },
            { value: 'moderate', label: 'Occasional' },
            { value: 'at_risk', label: 'Infrequent' },
            { value: 'inactive', label: 'Inactive' },
            { value: 'excused', label: 'Excused' },
          ]}
        />

        {uniqueRoles.length > 0 && (
          <FormSelectField
            id="mobile-role-filter"
            label="Role"
            value={selectedRole ?? 'all'}
            onChange={(val) => onRoleChange(val === 'all' ? null : val)}
            options={[
              { value: 'all', label: 'All Roles' },
              ...uniqueRoles.map((role) => ({ value: role, label: role })),
            ]}
          />
        )}
      </div>

      {/* Desktop Filter Tabs */}
      <div className="hidden sm:flex flex-col gap-2.5 rounded-xl border border-border/60 bg-surface-hover/20 p-3">
        <div className="flex flex-row items-center gap-3">
          <div className="flex-1 min-w-0">
            <Tabs
              value={effectiveConfidence ?? 'all'}
              onValueChange={(val) =>
                onConfidenceChange(val === 'all' ? null : (val as ConfidenceTier))
              }
            >
              <TabsList containerClassName="justify-start" className="w-auto">
                <TabsTrigger value="all" className="text-xs py-1 px-3">
                  All Tiers
                </TabsTrigger>
                <TabsTrigger value="solid" className="text-xs py-1 px-3">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />
                  Regular
                </TabsTrigger>
                <TabsTrigger value="moderate" className="text-xs py-1 px-3">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />
                  Occasional
                </TabsTrigger>
                <TabsTrigger value="at_risk" className="text-xs py-1 px-3">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500" />
                  Infrequent
                </TabsTrigger>
                <TabsTrigger value="inactive" className="text-xs py-1 px-3">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-muted" />
                  Inactive
                </TabsTrigger>
                <TabsTrigger value="excused" className="text-xs py-1 px-3">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-muted" />
                  Excused
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        {uniqueRoles.length > 0 && (
          <div className="flex flex-row items-center gap-3">
            <div className="flex-1 min-w-0">
              <Tabs
                value={selectedRole ?? 'all'}
                onValueChange={(val) => onRoleChange(val === 'all' ? null : val)}
              >
                <TabsList containerClassName="justify-start" className="w-auto">
                  <TabsTrigger value="all" className="text-xs py-1 px-3">
                    All Roles
                  </TabsTrigger>
                  {uniqueRoles.map((role) => (
                    <TabsTrigger key={role} value={role} className="text-xs py-1 px-3">
                      {role}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
          </div>
        )}
      </div>

      {/* Filtered Results Count & Clear Action */}
      <div className="flex items-center justify-between text-xs text-muted px-0.5">
        <span>
          Showing <strong className="font-semibold text-text">{filteredEntries.length}</strong>{' '}
          {filteredEntries.length === 1 ? 'volunteer' : 'volunteers'}
          {hasActiveFilters && <span> (filtered from {entries.length})</span>}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              onConfidenceChange(null);
              onRoleChange(null);
              onSearchQueryChange('');
            }}
            className="text-primary hover:underline font-medium cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {filteredEntries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          {getEmptyDirectoryMessage(searchQuery, effectiveConfidence, selectedRole)}
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
          {filteredEntries.map((entry) => {
            const excusedDetails = getMemberExcusedDetails(
              excusedMap,
              isoDateKey,
              entry.member,
              targetSlot,
            );
            const isExcused = excusedDetails.isExcused;
            const stats = attendanceScoreMap?.get(entry.member.id);
            const isInactive = isMemberInactiveWithoutAttendance(entry.member, stats);
            const avatarTurnupRate = isInactive ? undefined : stats?.turnupRate;
            const tooltip = getMemberConfidenceTooltip(
              isExcused,
              stats,
              confidenceThresholds,
              entry.member,
              excusedDetails.status,
              excusedDetails.isLongLeave,
            );

            return (
              <div
                role="button"
                tabIndex={0}
                key={entry.member.id}
                onClick={() => onSelectMember(entry.member)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectMember(entry.member);
                  }
                }}
                title={tooltip}
                aria-label={`${entry.member.full_name} - ${tooltip}`}
                className="flex flex-col items-center gap-2 rounded-xl border border-border p-3 hover:bg-primary/5 hover:border-primary/30 transition text-center cursor-pointer"
              >
                <ServiceScheduleAvatar
                  size="md"
                  name={entry.member.full_name}
                  avatarObjectKey={entry.member.avatar_object_key}
                  className="border-2 border-surface shadow-sm"
                  excused={isExcused}
                  excusedStatus={excusedDetails.status}
                  turnupRate={avatarTurnupRate}
                  thresholds={confidenceThresholds}
                />
                <div className="min-w-0 w-full">
                  <p className="truncate text-sm font-medium text-text">{entry.member.full_name}</p>
                  <p className="truncate text-xs text-muted">{entry.member.member_id}</p>
                  {entry.member.role && (
                    <p className="mt-1 truncate text-xs font-medium text-primary/70">
                      {entry.member.role}
                    </p>
                  )}
                  {slot === 'ALL' && entry.timeSlots && entry.timeSlots.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                      {entry.timeSlots.map((ts) => (
                        <Badge key={ts} variant="secondary" className="text-[10px] px-1.5 py-0.5">
                          {TIME_SLOT_LABELS[ts]}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {isExcused && (
                    <div className="mt-1 flex justify-center">
                      {excusedDetails.status === 'pending' ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-2 py-0.5 border-amber-500/50 text-amber-600 bg-amber-500/10 font-medium"
                        >
                          Pending {excusedDetails.isLongLeave ? 'Leave' : 'Excuse'}
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="text-[10px] px-2 py-0.5">
                          {excusedDetails.isLongLeave ? 'On Leave' : 'Excused'}
                        </Badge>
                      )}
                    </div>
                  )}
                  {isInactive && !isExcused && (
                    <div className="mt-1 flex justify-center">
                      <Badge
                        variant="destructive"
                        className="text-[10px] px-2 py-0.5 border-border/80 text-muted bg-surface-hover/60"
                      >
                        Inactive
                      </Badge>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
