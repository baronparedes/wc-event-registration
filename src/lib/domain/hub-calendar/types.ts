import type { AdminMember, MemberScheduleEntry, SundayKey, TimeSlot } from '@/lib/domain/members';
import type {
  RecruitmentApplicationStatus,
  RecruitmentRole,
  RecruitmentStageStatus,
  RecruitmentStepKey,
  RecruitmentStepNumber,
} from '@/lib/domain/recruitment';

export type ExcusedSlotData = {
  slots: Set<TimeSlot>;
  reasons?: Map<TimeSlot, string>;
  status?: 'approved' | 'pending';
  isLongLeave?: boolean;
};

export type ExcusedMemberMap = Map<string, Map<string, Set<TimeSlot> | ExcusedSlotData>>;

export type MilestoneType = 'birthday' | 'wedding_anniversary';

export type MilestoneEntry = {
  id: string;
  type: MilestoneType;
  member: AdminMember;
};

export type ScheduledRecruitmentEntry = {
  transactionId: string;
  applicationId: string;
  stepNumber: RecruitmentStepNumber;
  stepKey: RecruitmentStepKey;
  attemptNumber: number;
  status: Extract<RecruitmentStageStatus, 'scheduled' | 'in_progress' | 'completed'>;
  scheduledAt: string;
  isoDate: string;
  assignedReviewerName: string | null;
  fullName: string;
  nickname: string;
  avatarObjectKey: string | null;
  desiredRole: RecruitmentRole;
  confirmedRole: RecruitmentRole | null;
  applicationStatus: RecruitmentApplicationStatus;
  createdAt: string;
};

export type CalendarCell = {
  dayNumber: number | null;
  monthDayKey: string | null;
  isoDate?: string;
  isCurrentMonth: boolean;
  isSunday: boolean;
  sundayKey: SundayKey | null;
};

export type WeekRange = {
  weekNumber: number;
  startDate: Date;
  endDate: Date;
  days: Date[];
};

export type WeekCell = {
  date: Date;
  monthDayKey: string;
  isoDate?: string;
  scheduleEntries: MemberScheduleEntry[];
  milestoneEntries: MilestoneEntry[];
  recruitmentEntries?: ScheduledRecruitmentEntry[];
  isSunday: boolean;
  sundayKey: SundayKey | null;
};
