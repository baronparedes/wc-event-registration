import { useCallback, useEffect, useRef, useState } from 'react';

import { CalendarDays, Send, Share2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  SectionCard,
  UnderlineTabs,
} from '@/components/ui';
import { useAppSettingsQuery } from '@/hooks/domain/app-settings';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useSendUpcomingRecruitmentRemindersMutation,
  useSendUpcomingSundayForecastMutation,
} from '@/hooks/domain/hub-calendar';
import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import {
  DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS,
  DEFAULT_SERVICE_STAFFING_TARGETS,
} from '@/lib/domain/app-settings';
import {
  type ExcusedMemberMap,
  type MilestoneEntry,
  type ScheduledRecruitmentEntry,
  isMemberExcused,
  toIsoDateKey,
} from '@/lib/domain/hub-calendar';
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';
import {
  fetchAdminRecruitmentApplicationDetail,
  fetchRecruitmentSettings,
} from '@/lib/domain/recruitment';
import { RecruitmentApplicantDetailDialog } from '@/pages/admin/recruitment/components';

import type { ConfidenceThresholds, ConfidenceTier, VolunteerTargetsBySlot } from '../utils';
import { ExportSundaySchedulesButton } from './ExportSundaySchedulesButton';
import { MemberQuickViewDialog } from './MemberQuickViewDialog';
import { ShareSundayScheduleDialog } from './ShareSundayScheduleDialog';
import { StandInRecommenderModal } from './StandInRecommenderModal';
import { VolunteerStaffingModeler } from './VolunteerStaffingModeler';
import { DateMilestonesSection } from './selected-date-details/DateMilestonesSection';
import { DateRecruitmentsSection } from './selected-date-details/DateRecruitmentsSection';
import {
  type PrintAllRecruitmentsJob,
  PrintAllRecruitmentsPortal,
} from './selected-date-details/PrintAllRecruitmentsPortal';
import { ServiceMemberDirectory } from './selected-date-details/ServiceMemberDirectory';

function formatSelectedDate(year: number, monthIndex: number, day: number): string {
  const date = new Date(year, monthIndex, day);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatForecastSentMessage(
  sundayDate: string,
  emailDeliveries: number,
  pushDeliveries: number,
): string {
  const emailLabel = emailDeliveries === 1 ? 'email' : 'emails';
  return `Forecast sent for ${sundayDate} (${emailDeliveries} ${emailLabel}, ${pushDeliveries} push)`;
}

function formatRecruitmentRemindersSentMessage(
  sundayDate: string,
  totalActivities: number,
  emailDeliveries: number,
  pushDeliveries: number,
): string {
  const sessionLabel = totalActivities === 1 ? 'session' : 'sessions';
  const emailLabel = emailDeliveries === 1 ? 'email' : 'emails';
  return `Recruitment reminders sent for ${sundayDate} (${totalActivities} ${sessionLabel}, ${emailDeliveries} ${emailLabel}, ${pushDeliveries} push)`;
}

const TIME_SLOT_TABS: { slot: TimeSlot | 'ALL'; label: string }[] = [
  { slot: '9AM', label: '9:00 AM' },
  { slot: '12NN', label: '12:00 NN' },
  { slot: '3PM', label: '3:00 PM' },
  { slot: 'ALL', label: 'All Sunday' },
];

type SelectedDateDetailsProps = {
  viewYear: number;
  viewMonthIndex: number;
  selectedDayNumber: number;
  selectedMilestones: MilestoneEntry[];
  selectedRecruitments?: ScheduledRecruitmentEntry[];
  showRecruitmentsSection?: boolean;
  selectedEntries: MemberScheduleEntry[];
  entriesByTimeSlot: Record<TimeSlot, MemberScheduleEntry[]>;
  isCurrentSelectedSunday: boolean;
  excusedMap?: ExcusedMemberMap;
  attendanceScoreMap?: Map<string, MemberAttendanceStats>;
  activeTab: TimeSlot | 'ALL';
  selectedRole: string | null;
  selectedConfidence?: ConfidenceTier | null;
  searchQuery: string;
  allMembers?: AdminMember[];
  allScheduleEntries?: MemberScheduleEntry[];
  onTabChange: (slot: TimeSlot | 'ALL') => void;
  onRoleChange: (role: string | null) => void;
  onConfidenceChange?: (tier: ConfidenceTier | null) => void;
  onSearchQueryChange: (query: string) => void;
};

export function SelectedDateDetails({
  viewYear,
  viewMonthIndex,
  selectedDayNumber,
  selectedMilestones,
  selectedRecruitments = [],
  showRecruitmentsSection = false,
  selectedEntries,
  entriesByTimeSlot,
  isCurrentSelectedSunday,
  excusedMap,
  attendanceScoreMap,
  activeTab,
  selectedRole,
  selectedConfidence,
  searchQuery,
  allMembers,
  allScheduleEntries,
  onTabChange,
  onRoleChange,
  onConfidenceChange,
  onSearchQueryChange,
}: SelectedDateDetailsProps) {
  const [searchParams] = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);
  const [internalConfidence, setInternalConfidence] = useState<ConfidenceTier | null>(null);
  const effectiveConfidence =
    selectedConfidence !== undefined ? selectedConfidence : internalConfidence;
  const handleConfidenceChange = onConfidenceChange ?? setInternalConfidence;

  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSendForecastOpen, setIsSendForecastOpen] = useState(false);
  const [isSendRecruitmentRemindersOpen, setIsSendRecruitmentRemindersOpen] = useState(false);
  const [selectedMemberForQuickView, setSelectedMemberForQuickView] = useState<AdminMember | null>(
    null,
  );
  const [selectedRecruitmentApplicationId, setSelectedRecruitmentApplicationId] = useState<
    string | null
  >(null);
  const [isPrintingAllRecruitments, setIsPrintingAllRecruitments] = useState(false);
  const [printAllRecruitmentsJob, setPrintAllRecruitmentsJob] =
    useState<PrintAllRecruitmentsJob | null>(null);
  const { can } = useAdminAuthQuery();
  const canWriteAdminData = can('canWriteAdminData');
  const canManageRecruitment = can('canManageRecruitment');
  const sendForecastMutation = useSendUpcomingSundayForecastMutation();
  const sendRecruitmentRemindersMutation = useSendUpcomingRecruitmentRemindersMutation();
  const { data: appSettings } = useAppSettingsQuery();
  const forecastRecipientRoles = appSettings?.upcoming_sunday_forecast_config?.recipient_roles ?? [
    'OIC',
  ];
  const recruitmentDigestRoles = appSettings?.upcoming_recruitment_reminders_config
    ?.recipient_roles ?? ['vmt', 'admin', 'super_admin'];
  const dbTargets = appSettings?.service_staffing_targets ?? DEFAULT_SERVICE_STAFFING_TARGETS;
  const volunteerTargets: VolunteerTargetsBySlot = {
    '9AM': dbTargets['9AM'] ?? DEFAULT_SERVICE_STAFFING_TARGETS['9AM'],
    '12NN': dbTargets['12NN'] ?? DEFAULT_SERVICE_STAFFING_TARGETS['12NN'],
    '3PM': dbTargets['3PM'] ?? DEFAULT_SERVICE_STAFFING_TARGETS['3PM'],
  };
  const dbThresholds =
    appSettings?.forecast_confidence_thresholds ?? DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS;
  const confidenceThresholds: ConfidenceThresholds = {
    solid: dbThresholds.solid,
    moderate: dbThresholds.moderate,
    defaultTurnupRate: dbThresholds.default_turnup_rate,
  };
  const [standInTarget, setStandInTarget] = useState<{
    role: string;
    slot: TimeSlot;
    neededCount?: number;
    excusedMember?: AdminMember | null;
  } | null>(null);

  useEffect(() => {
    if (searchParams.has('date') && containerRef.current) {
      containerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [searchParams]);

  const isoDateKey = toIsoDateKey(viewYear, viewMonthIndex + 1, selectedDayNumber);
  const totalSlotAssignments =
    entriesByTimeSlot['9AM'].length +
    entriesByTimeSlot['12NN'].length +
    entriesByTimeSlot['3PM'].length;

  const handleConfirmSendForecast = async () => {
    try {
      const result = await sendForecastMutation.mutateAsync({ sunday_date: isoDateKey });
      setIsSendForecastOpen(false);
      toast.success(
        formatForecastSentMessage(
          result.forecast.sundayDate,
          result.emailDeliveries,
          result.pushDeliveries,
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to send Sunday forecast notification',
      );
    }
  };

  const handleConfirmSendRecruitmentReminders = async () => {
    try {
      const result = await sendRecruitmentRemindersMutation.mutateAsync({
        sunday_date: isoDateKey,
        force: true,
      });
      setIsSendRecruitmentRemindersOpen(false);
      if (result.skipped) {
        toast.info(`No upcoming scheduled recruitment sessions found for ${result.sundayDate}.`);
        return;
      }
      toast.success(
        formatRecruitmentRemindersSentMessage(
          result.sundayDate,
          result.totalActivities,
          result.emailDeliveries,
          result.pushDeliveries,
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to send recruitment activity reminders',
      );
    }
  };

  const renderServiceScheduleContent = () => {
    if (!isCurrentSelectedSunday) {
      return (
        <p className="py-3 text-sm text-muted">
          Sunday services are only scheduled on Sundays. Select a Sunday on the calendar to view
          volunteer teams.
        </p>
      );
    }

    if (selectedEntries.length === 0) {
      return (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="No schedules on this Sunday"
          description="No members are scheduled for this Sunday."
          className="px-4 py-8"
        />
      );
    }

    return (
      <div className="space-y-5">
        <div>
          <UnderlineTabs<TimeSlot | 'ALL'>
            value={activeTab}
            onChange={onTabChange}
            ariaLabel="Service time slots"
            className="mb-4"
            options={TIME_SLOT_TABS.map(({ slot, label }) => {
              const count = slot === 'ALL' ? totalSlotAssignments : entriesByTimeSlot[slot].length;
              return {
                value: slot,
                label,
                badge: count > 0 ? count : undefined,
              };
            })}
          />

          <div className="space-y-4">
            <VolunteerStaffingModeler
              entriesByTimeSlot={entriesByTimeSlot}
              activeSlot={activeTab}
              excusedMap={excusedMap}
              attendanceScoreMap={attendanceScoreMap}
              isoDateKey={isoDateKey}
              targets={volunteerTargets}
              onSaveTargets={() => {}}
              thresholds={confidenceThresholds}
              onSaveThresholds={() => {}}
              onOpenStandIn={(role, slot, neededCount) => {
                setStandInTarget({
                  role,
                  slot: slot || (activeTab === 'ALL' ? '9AM' : activeTab),
                  neededCount,
                });
              }}
            />

            <ServiceMemberDirectory
              slot={activeTab}
              isoDateKey={isoDateKey}
              selectedEntries={selectedEntries}
              entriesByTimeSlot={entriesByTimeSlot}
              excusedMap={excusedMap}
              attendanceScoreMap={attendanceScoreMap}
              confidenceThresholds={confidenceThresholds}
              effectiveConfidence={effectiveConfidence}
              selectedRole={selectedRole}
              searchQuery={searchQuery}
              onConfidenceChange={handleConfidenceChange}
              onRoleChange={onRoleChange}
              onSearchQueryChange={onSearchQueryChange}
              onSelectMember={setSelectedMemberForQuickView}
            />
          </div>
        </div>
      </div>
    );
  };

  const handlePrintAllComplete = useCallback(() => {
    setPrintAllRecruitmentsJob(null);
  }, []);

  const handlePrintAllRecruitments = async () => {
    const uniqueApplicationIds = Array.from(
      new Set(selectedRecruitments.map((entry) => entry.applicationId)),
    );
    if (uniqueApplicationIds.length === 0) return;

    setIsPrintingAllRecruitments(true);
    try {
      const [settings, ...details] = await Promise.all([
        fetchRecruitmentSettings(),
        ...uniqueApplicationIds.map((id) => fetchAdminRecruitmentApplicationDetail(id)),
      ]);

      setPrintAllRecruitmentsJob({
        isoDateKey,
        items: details,
        surveyQuestions: settings?.survey_questions ?? [],
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load applicant info for printing',
      );
    } finally {
      setIsPrintingAllRecruitments(false);
    }
  };

  return (
    <div ref={containerRef}>
      <SectionCard
        title="Selected Date Details"
        subtitle={formatSelectedDate(viewYear, viewMonthIndex, selectedDayNumber)}
        wrapperClassName="rounded-2xl border border-border bg-surface p-4 sm:p-6 shadow-sm"
      >
        <div className="space-y-8">
          <DateMilestonesSection
            selectedMilestones={selectedMilestones}
            isoDateKey={isoDateKey}
            excusedMap={excusedMap}
            onSelectMember={setSelectedMemberForQuickView}
          />

          {showRecruitmentsSection && (
            <DateRecruitmentsSection
              selectedRecruitments={selectedRecruitments}
              onSelectRecruitment={(entry) => {
                setPrintAllRecruitmentsJob(null);
                setSelectedRecruitmentApplicationId(entry.applicationId);
              }}
              canSendReminders={canManageRecruitment}
              isSendingReminders={sendRecruitmentRemindersMutation.isPending}
              onSendReminders={() => setIsSendRecruitmentRemindersOpen(true)}
              isPrintingAll={isPrintingAllRecruitments}
              onPrintAll={handlePrintAllRecruitments}
            />
          )}

          <div className="pt-2">
            <div className="flex flex-col gap-3 border-b border-border pb-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-heading text-lg font-semibold text-text">
                    Service Schedules
                  </h3>
                  {isCurrentSelectedSunday && selectedEntries.length > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {selectedEntries.length} scheduled
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted mt-0.5">
                  {isCurrentSelectedSunday
                    ? 'Scheduled service volunteers and teams for this Sunday'
                    : 'Service schedules are held on Sundays'}
                </p>
              </div>
              {isCurrentSelectedSunday && selectedEntries.length > 0 && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto sm:justify-end">
                  {canWriteAdminData && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primaryOutline"
                      className="w-full sm:w-auto justify-center"
                      disabled={sendForecastMutation.isPending}
                      onClick={() => setIsSendForecastOpen(true)}
                    >
                      <Send className="mr-1.5 h-4 w-4" />
                      Send Forecast
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="primaryOutline"
                    className="w-full sm:w-auto justify-center"
                    onClick={() => setIsShareOpen(true)}
                  >
                    <Share2 className="mr-1.5 h-4 w-4" />
                    Share Schedule
                  </Button>
                  <ExportSundaySchedulesButton
                    selectedEntries={selectedEntries}
                    year={viewYear}
                    monthIndex={viewMonthIndex}
                    dayNumber={selectedDayNumber}
                    excusedMap={excusedMap}
                    attendanceScoreMap={attendanceScoreMap}
                    className="w-full sm:w-auto justify-center"
                  />
                </div>
              )}
            </div>

            {renderServiceScheduleContent()}
          </div>
        </div>
      </SectionCard>

      <ShareSundayScheduleDialog
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        year={viewYear}
        monthIndex={viewMonthIndex}
        dayNumber={selectedDayNumber}
        entriesByTimeSlot={entriesByTimeSlot}
        excusedMap={excusedMap}
        attendanceScoreMap={attendanceScoreMap}
        volunteerTargets={volunteerTargets}
        confidenceThresholds={confidenceThresholds}
      />

      <ConfirmDialog
        isOpen={isSendForecastOpen}
        title="Send Sunday Forecast Notification?"
        description={`Send the schedule forecast and AI prep summary for ${isoDateKey} to configured roles (${forecastRecipientRoles.join(', ')}) via in-app notification, web push, and email.`}
        confirmLabel="Send Forecast"
        confirmLoadingLabel="Sending..."
        isPending={sendForecastMutation.isPending}
        onConfirm={handleConfirmSendForecast}
        onCancel={() => setIsSendForecastOpen(false)}
      />

      <ConfirmDialog
        isOpen={isSendRecruitmentRemindersOpen}
        title="Send Recruitment Activity Reminders?"
        description={`Send email, in-app, and push reminders for scheduled recruitment sessions on ${isoDateKey} to applicants, assigned coaches, and configured digest roles (${recruitmentDigestRoles.join(', ')}).`}
        confirmLabel="Send Reminders"
        confirmLoadingLabel="Sending..."
        isPending={sendRecruitmentRemindersMutation.isPending}
        onConfirm={handleConfirmSendRecruitmentReminders}
        onCancel={() => setIsSendRecruitmentRemindersOpen(false)}
      />

      <MemberQuickViewDialog
        isOpen={selectedMemberForQuickView !== null}
        onClose={() => setSelectedMemberForQuickView(null)}
        member={selectedMemberForQuickView}
        stats={
          selectedMemberForQuickView
            ? attendanceScoreMap?.get(selectedMemberForQuickView.id)
            : undefined
        }
        isExcused={
          selectedMemberForQuickView
            ? isMemberExcused(
                excusedMap,
                isoDateKey,
                selectedMemberForQuickView,
                activeTab === 'ALL' ? undefined : activeTab,
              )
            : false
        }
        thresholds={confidenceThresholds}
      />

      {selectedRecruitmentApplicationId !== null && (
        <RecruitmentApplicantDetailDialog
          applicationId={selectedRecruitmentApplicationId}
          isOpen
          onClose={() => setSelectedRecruitmentApplicationId(null)}
        />
      )}

      <PrintAllRecruitmentsPortal
        job={printAllRecruitmentsJob}
        onComplete={handlePrintAllComplete}
      />

      <StandInRecommenderModal
        isOpen={standInTarget !== null}
        onClose={() => setStandInTarget(null)}
        targetDate={isoDateKey}
        timeSlot={standInTarget?.slot ?? '9AM'}
        role={standInTarget?.role ?? ''}
        neededCount={standInTarget?.neededCount}
        excusedMember={standInTarget?.excusedMember}
        allMembers={allMembers ?? []}
        scheduleEntries={allScheduleEntries ?? selectedEntries}
        excusedMap={excusedMap}
        attendanceScoreMap={attendanceScoreMap}
        thresholds={confidenceThresholds}
      />
    </div>
  );
}
