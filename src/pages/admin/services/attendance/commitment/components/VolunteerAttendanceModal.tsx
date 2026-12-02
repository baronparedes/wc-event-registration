import { useMemo, useState } from 'react';

import { parseISO } from 'date-fns';
import { CalendarCheck, Clock, Handshake, TrendingUp, UserCheck, UserX } from 'lucide-react';

import { Avatar, Badge, CollapsibleSectionCard, Dialog, Spinner } from '@/components/ui';
import {
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui/ListTable';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import type { CommitmentDashboardStat } from '@/hooks/domain/services';
import { useVolunteerAttendanceLogQuery } from '@/hooks/domain/services';
import { calculateAttendanceScore } from '@/lib/domain/services/service-commitment-scoring';
import { formatTimeOnly } from '@/lib/infrastructure';

import type { DashboardTimeframe } from './CommitmentDashboardFilters';
import { CommitmentSummaryCard } from './CommitmentSummaryCards';

export interface VolunteerAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  volunteer: CommitmentDashboardStat | null;
  timeframe: DashboardTimeframe;
  startDate: string;
  endDate: string;
}

type ViewMode = 'DETAILED' | 'MATRIX';

export function VolunteerAttendanceModal({
  isOpen,
  onClose,
  volunteer,
  timeframe,
  startDate,
  endDate,
}: VolunteerAttendanceModalProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('DETAILED');

  const { data: logs, isLoading } = useVolunteerAttendanceLogQuery({
    user_id: volunteer?.user_id ?? '',
    start_date: startDate,
    end_date: endDate,
  });

  const processedLogs = useMemo(() => {
    if (!logs) return [];

    return logs.map((log) => {
      const date = parseISO(log.service_date);
      const dayOfWeek = date.getDay();
      const dayOfMonth = date.getDate();
      const weekNumber = Math.ceil(dayOfMonth / 7);

      let weekStr = '1st';
      if (weekNumber === 2) weekStr = '2nd';
      else if (weekNumber === 3) weekStr = '3rd';
      else if (weekNumber === 4) weekStr = '4th';
      else if (weekNumber === 5) weekStr = '5th';

      return {
        ...log,
        weekLabel: dayOfWeek === 0 ? `${weekStr} Sunday` : `${weekStr} Day`,
      };
    });
  }, [logs]);

  const loginLogs = useMemo(
    () => processedLogs.filter((log) => log.status === 'present'),
    [processedLogs],
  );

  const absentLogs = useMemo(
    () => processedLogs.filter((log) => log.status === 'absent'),
    [processedLogs],
  );

  const excusedLogs = useMemo(
    () => processedLogs.filter((log) => log.status === 'excused'),
    [processedLogs],
  );

  const pendingExcusedLogs = useMemo(
    () => processedLogs.filter((log) => log.status === 'pending_excusal'),
    [processedLogs],
  );

  const sections = useMemo(
    () => [
      {
        key: 'logins',
        title: 'LOGINS',
        dotColor: 'bg-primary',
        titleColor: 'text-primary',
        logs: loginLogs,
        emptyMessage: 'No attendance records found for this period.',
        renderSlot: (log: (typeof processedLogs)[number]) => (
          <div className="flex items-center gap-1.5">
            <Badge>{log.time_slot}</Badge>
            {log.is_walk_in && <Badge variant="secondary">Walk-in</Badge>}
          </div>
        ),
      },
      {
        key: 'absences',
        title: 'ABSENCES',
        dotColor: 'bg-rose-500',
        titleColor: 'text-rose-600',
        logs: absentLogs,
        emptyMessage: 'No absences recorded for this period.',
        renderSlot: (log: (typeof processedLogs)[number]) => (
          <Badge variant="destructive">{log.time_slot}</Badge>
        ),
      },
      {
        key: 'excused',
        title: 'EXCUSED',
        dotColor: 'bg-amber-500',
        titleColor: 'text-amber-600',
        logs: excusedLogs,
        emptyMessage: 'No excused records found for this period.',
        renderSlot: (log: (typeof processedLogs)[number]) => (
          <Badge variant="accent">{log.time_slot}</Badge>
        ),
        hideWhenEmpty: true,
      },
      {
        key: 'pending_excuses',
        title: 'PENDING EXCUSES',
        dotColor: 'bg-accent',
        titleColor: 'text-amber-700',
        logs: pendingExcusedLogs,
        emptyMessage: 'No pending excuse requests for this period.',
        renderSlot: (log: (typeof processedLogs)[number]) => (
          <div className="flex items-center gap-1.5">
            <Badge
              variant="outline"
              className="border-dashed border-accent bg-accent/15 text-amber-800"
            >
              {log.time_slot}
            </Badge>
            <span className="text-xs text-muted">Pending Approval</span>
          </div>
        ),
        hideWhenEmpty: true,
      },
    ],
    [loginLogs, absentLogs, excusedLogs, pendingExcusedLogs],
  );

  const matrixRows = useMemo(() => {
    if (!processedLogs || processedLogs.length === 0) return [];

    const groupedByDate = new Map<string, typeof processedLogs>();

    for (const log of processedLogs) {
      const existing = groupedByDate.get(log.service_date);
      if (existing) {
        existing.push(log);
      } else {
        groupedByDate.set(log.service_date, [log]);
      }
    }

    const slotOrder: Record<string, number> = { '9AM': 1, '12NN': 2, '3PM': 3 };

    return Array.from(groupedByDate.entries()).map(([serviceDate, dateLogs]) => {
      const weekLabel = dateLogs[0]?.weekLabel ?? '';

      // Committed: present & not walk-in, absent, excused, or pending
      const committedSlots = dateLogs
        .filter(
          (l) =>
            (!l.is_walk_in && l.status === 'present') ||
            l.status === 'absent' ||
            l.status === 'excused' ||
            l.status === 'pending_excusal',
        )
        .map((l) => l.time_slot)
        .sort((a, b) => (slotOrder[a] ?? 99) - (slotOrder[b] ?? 99));

      // Logins
      const loginSlots = dateLogs
        .filter((l) => l.status === 'present')
        .map((l) => ({ timeSlot: l.time_slot, isWalkIn: l.is_walk_in }))
        .sort((a, b) => (slotOrder[a.timeSlot] ?? 99) - (slotOrder[b.timeSlot] ?? 99));

      // Absents
      const absentSlots = dateLogs
        .filter((l) => l.status === 'absent')
        .map((l) => l.time_slot)
        .sort((a, b) => (slotOrder[a] ?? 99) - (slotOrder[b] ?? 99));

      // Walk-ins
      const walkInSlots = dateLogs
        .filter((l) => l.status === 'present' && l.is_walk_in)
        .map((l) => l.time_slot)
        .sort((a, b) => (slotOrder[a] ?? 99) - (slotOrder[b] ?? 99));

      // Excused
      const excusedSlots = dateLogs
        .filter((l) => l.status === 'excused')
        .map((l) => l.time_slot)
        .sort((a, b) => (slotOrder[a] ?? 99) - (slotOrder[b] ?? 99));

      // Pending Excuses
      const pendingExcusedSlots = dateLogs
        .filter((l) => l.status === 'pending_excusal')
        .map((l) => l.time_slot)
        .sort((a, b) => (slotOrder[a] ?? 99) - (slotOrder[b] ?? 99));

      // Score calculation
      const attendedCommitted = dateLogs.filter(
        (l) => l.status === 'present' && !l.is_walk_in,
      ).length;
      const absences = absentSlots.length;
      const excused = excusedSlots.length;

      const isFifthSunday = parseISO(serviceDate).getDate() >= 29;

      const wi5th = isFifthSunday
        ? dateLogs.filter((l) => l.status === 'present' && l.is_walk_in).length
        : 0;

      const wi9or3 = !isFifthSunday
        ? dateLogs.filter(
            (l) =>
              l.status === 'present' &&
              l.is_walk_in &&
              (l.time_slot === '9AM' || l.time_slot === '3PM'),
          ).length
        : 0;

      const score = calculateAttendanceScore({
        attended: attendedCommitted,
        absences,
        excused,
        wi9or3,
        wi5th,
      });

      return {
        serviceDate,
        weekLabel,
        committedSlots,
        loginSlots,
        absentSlots,
        walkInSlots,
        excusedSlots,
        pendingExcusedSlots,
        score,
      };
    });
  }, [processedLogs]);

  if (!volunteer) return null;

  const timeframeLabels: Record<DashboardTimeframe, string> = {
    YTD: 'YTD · Year to Date',
    Q1: 'Q1 · Jan – Mar',
    Q2: 'Q2 · Apr – Jun',
    Q3: 'Q3 · Jul – Sep',
    Q4: 'Q4 · Oct – Dec',
  };

  const titleContent = (
    <div className="flex items-center gap-3">
      <Avatar
        name={volunteer.full_name}
        avatarObjectKey={volunteer.avatar_object_key}
        size="md"
        className="h-11 w-11 text-sm shrink-0"
      />
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex items-center gap-2">
          <Dialog.Title className="text-xl font-bold font-heading text-text truncate">
            {volunteer.full_name}
          </Dialog.Title>
          {volunteer.nickname && (
            <span className="font-normal text-muted">({volunteer.nickname})</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {volunteer.role && <Badge className="text-xs">{volunteer.role}</Badge>}
          {volunteer.category && (
            <>
              <span>{volunteer.category}</span>
              <span>&middot;</span>
            </>
          )}
          <span>Since {volunteer.start_date || 'Unknown'}</span>
          <span>&middot;</span>
          <span className="font-semibold text-primary">{timeframeLabels[timeframe]}</span>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="7xl"
      containerClassName="overflow-x-hidden"
      className="max-md:max-w-[calc(100vw-2rem)] min-w-0"
    >
      <Dialog.Header showCloseButton>{titleContent}</Dialog.Header>
      <Dialog.Body className="mt-4 flex flex-col gap-4 min-w-0 max-w-full">
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-6">
          <CommitmentSummaryCard
            title="Committed"
            value={volunteer.committed}
            icon={<CalendarCheck className="h-4 w-4" />}
            variant="primary"
          />
          <CommitmentSummaryCard
            title="Attended"
            value={volunteer.attended}
            icon={<UserCheck className="h-4 w-4" />}
            variant="secondary"
          />
          <CommitmentSummaryCard
            title="Absences"
            value={volunteer.absences}
            icon={<UserX className="h-4 w-4" />}
            variant="danger"
          />
          <CommitmentSummaryCard
            title="Excused"
            value={volunteer.excused}
            icon={<Clock className="h-4 w-4" />}
            variant="accent"
          />
          <CommitmentSummaryCard
            title="Walk-Ins"
            value={volunteer.wi_9am_3pm + volunteer.wi_12nn + (volunteer.wi_5th_sunday ?? 0)}
            icon={<Handshake className="h-4 w-4" />}
            variant="secondary"
          />
          <CommitmentSummaryCard
            title="Attendance"
            value={volunteer.attendance_score}
            icon={<TrendingUp className="h-4 w-4" />}
            variant={volunteer.attendance_score < 0 ? 'danger' : 'primary'}
          />
        </div>

        <Tabs value={viewMode} onValueChange={(val) => setViewMode(val as ViewMode)}>
          <TabsList className="w-auto">
            <TabsTrigger value="DETAILED">Detailed</TabsTrigger>
            <TabsTrigger value="MATRIX">Matrix</TabsTrigger>
          </TabsList>

          <TabsContent value="DETAILED" className="mt-4">
            <div className="flex flex-col gap-4">
              {sections
                .filter((section) => !section.hideWhenEmpty || section.logs.length > 0)
                .map((section) => (
                  <CollapsibleSectionCard
                    key={section.key}
                    title={
                      <div className="flex items-center gap-1.5">
                        <div className={`h-1.5 w-1.5 rounded-full ${section.dotColor}`} />
                        <span
                          className={`font-bold tracking-wider text-xs font-heading ${section.titleColor}`}
                        >
                          {section.title} &mdash; {section.logs.length} RECORDS
                        </span>
                      </div>
                    }
                    defaultExpanded={true}
                    wrapperClassName="overflow-hidden rounded-lg border border-border bg-surface shadow-xs"
                    headerWrapperClassName="px-3 py-2 border-b border-border bg-surface-hover/50"
                    titleClassName="w-full"
                  >
                    <ListTable density="dense" className="table-fixed text-sm">
                      <ListTableHead>
                        <ListTableHeaderRow>
                          <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[25%]">
                            Date
                          </ListTableHeaderCell>
                          <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[25%]">
                            Week
                          </ListTableHeaderCell>
                          <ListTableHeaderCell
                            colSpan={section.key === 'logins' ? 1 : 2}
                            className={`!py-1.5 !px-3 text-xs ${
                              section.key === 'logins' ? 'w-[25%]' : 'w-[50%]'
                            }`}
                          >
                            Time Slot
                          </ListTableHeaderCell>
                          {section.key === 'logins' && (
                            <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[25%]">
                              Login Time
                            </ListTableHeaderCell>
                          )}
                        </ListTableHeaderRow>
                      </ListTableHead>
                      <ListTableBody>
                        {(() => {
                          if (isLoading) {
                            return (
                              <ListTableRow hover="none">
                                <ListTableCell colSpan={4} className="!py-4 text-center">
                                  <Spinner size="sm" className="mx-auto text-primary" />
                                </ListTableCell>
                              </ListTableRow>
                            );
                          }

                          if (section.logs.length === 0) {
                            return (
                              <ListTableRow hover="none">
                                <ListTableCell
                                  colSpan={4}
                                  className="!py-2.5 !px-3 text-center text-sm text-muted"
                                >
                                  {section.emptyMessage}
                                </ListTableCell>
                              </ListTableRow>
                            );
                          }

                          return section.logs.map((log) => (
                            <ListTableRow
                              key={log.id ?? `${section.key}-${log.service_date}-${log.time_slot}`}
                            >
                              <ListTableCell className="!py-1.5 !px-3 font-medium text-text">
                                {log.service_date}
                              </ListTableCell>
                              <ListTableCell className="!py-1.5 !px-3 text-text">
                                {log.weekLabel}
                              </ListTableCell>
                              <ListTableCell
                                colSpan={section.key === 'logins' ? 1 : 2}
                                className="!py-1.5 !px-3"
                              >
                                {section.renderSlot(log)}
                              </ListTableCell>
                              {section.key === 'logins' && (
                                <ListTableCell className="!py-1.5 !px-3 text-text">
                                  {log.checked_in_at ? formatTimeOnly(log.checked_in_at) : '-'}
                                </ListTableCell>
                              )}
                            </ListTableRow>
                          ));
                        })()}
                      </ListTableBody>
                    </ListTable>
                  </CollapsibleSectionCard>
                ))}
            </div>
          </TabsContent>

          <TabsContent value="MATRIX" className="mt-4 min-w-0 max-w-full">
            <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-xs min-w-0 max-w-full">
              <ListTable density="dense" className="table-fixed text-sm min-w-[1120px]">
                <ListTableHead>
                  <ListTableHeaderRow>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[110px] whitespace-nowrap">
                      Date
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[115px] whitespace-nowrap">
                      Week
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[110px] text-center whitespace-nowrap">
                      Attendance
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[155px] text-center whitespace-nowrap">
                      Committed
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[155px] text-center whitespace-nowrap">
                      Login Slots
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[155px] text-center whitespace-nowrap">
                      Absents
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[155px] text-center whitespace-nowrap">
                      Walk-In
                    </ListTableHeaderCell>
                    <ListTableHeaderCell className="!py-1.5 !px-3 text-xs w-[155px] text-center whitespace-nowrap">
                      Excused
                    </ListTableHeaderCell>
                  </ListTableHeaderRow>
                </ListTableHead>
                <ListTableBody>
                  {(() => {
                    if (isLoading) {
                      return (
                        <ListTableRow hover="none">
                          <ListTableCell colSpan={8} className="!py-4 text-center">
                            <Spinner size="sm" className="mx-auto text-primary" />
                          </ListTableCell>
                        </ListTableRow>
                      );
                    }

                    if (matrixRows.length === 0) {
                      return (
                        <ListTableRow hover="none">
                          <ListTableCell
                            colSpan={8}
                            className="!py-4 !px-3 text-center text-sm text-muted"
                          >
                            No attendance records found for this period.
                          </ListTableCell>
                        </ListTableRow>
                      );
                    }

                    return matrixRows.map((row) => {
                      let scoreBadge = <Badge variant="outline">0</Badge>;
                      if (row.score > 0) {
                        scoreBadge = <Badge variant="default">+{row.score}</Badge>;
                      } else if (row.score < 0) {
                        scoreBadge = <Badge variant="destructive">{row.score}</Badge>;
                      }

                      return (
                        <ListTableRow key={row.serviceDate}>
                          <ListTableCell className="!py-1.5 !px-3 font-medium text-text whitespace-nowrap">
                            {row.serviceDate}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-text whitespace-nowrap">
                            {row.weekLabel}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {scoreBadge}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {row.committedSlots.length > 0 ? (
                              <Badge>{row.committedSlots.join(', ')}</Badge>
                            ) : (
                              <span className="text-muted">&mdash;</span>
                            )}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {row.loginSlots.length > 0 ? (
                              <Badge>{row.loginSlots.map((s) => s.timeSlot).join(', ')}</Badge>
                            ) : (
                              <span className="text-muted">&mdash;</span>
                            )}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {row.absentSlots.length > 0 ? (
                              <Badge variant="destructive">{row.absentSlots.join(', ')}</Badge>
                            ) : (
                              <span className="text-muted">&mdash;</span>
                            )}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {row.walkInSlots.length > 0 ? (
                              <Badge variant="secondary">{row.walkInSlots.join(', ')}</Badge>
                            ) : (
                              <span className="text-muted">&mdash;</span>
                            )}
                          </ListTableCell>
                          <ListTableCell className="!py-1.5 !px-3 text-center whitespace-nowrap">
                            {row.excusedSlots.length > 0 || row.pendingExcusedSlots.length > 0 ? (
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                {row.excusedSlots.length > 0 && (
                                  <Badge variant="accent">{row.excusedSlots.join(', ')}</Badge>
                                )}
                                {row.pendingExcusedSlots.length > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="border-dashed border-accent bg-accent/15 text-amber-800"
                                    title="Pending Approval"
                                  >
                                    {row.pendingExcusedSlots.join(', ')} (Pending)
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted">&mdash;</span>
                            )}
                          </ListTableCell>
                        </ListTableRow>
                      );
                    });
                  })()}
                </ListTableBody>
              </ListTable>
            </div>
          </TabsContent>
        </Tabs>
      </Dialog.Body>
    </Dialog>
  );
}
