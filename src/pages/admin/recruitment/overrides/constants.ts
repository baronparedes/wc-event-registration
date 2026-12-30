import {
  RECRUITMENT_ROLES,
  RECRUITMENT_STEPS,
  type RecruitmentApplicationStatus,
  type RecruitmentStageStatus,
} from '@/lib/domain/recruitment';

export const COACHING_STEP_SET = new Set<number>([2, 3, 4, 5, 6]);

export const APPLICATION_STATUS_OPTIONS: Array<{
  value: RecruitmentApplicationStatus;
  label: string;
}> = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'deployed', label: 'Deployed' },
  { value: 'archived', label: 'Archived' },
  { value: 'declined', label: 'Declined' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export const STEP_STATUS_OPTIONS: Array<{
  value: RecruitmentStageStatus;
  label: string;
}> = [
  { value: 'locked', label: 'Locked' },
  { value: 'pending', label: 'Pending' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
  { value: 'declined', label: 'Declined' },
];

export const CURRENT_STEP_OPTIONS = RECRUITMENT_STEPS.map((step) => ({
  value: String(step.stepNumber),
  label: `Step ${step.stepNumber}: ${step.shortLabel}`,
}));

export const ROLE_OPTIONS = RECRUITMENT_ROLES.map((role) => ({
  value: role,
  label: role,
}));

export const CONFIRMED_ROLE_OPTIONS = [
  { value: '', label: 'Unconfirmed' },
  ...RECRUITMENT_ROLES.map((role) => ({
    value: role,
    label: role,
  })),
];

export function formatApplicationStatusLabel(status: RecruitmentApplicationStatus): string {
  return APPLICATION_STATUS_OPTIONS.find((opt) => opt.value === status)?.label ?? status;
}

export function formatStepStatusLabel(status: RecruitmentStageStatus): string {
  return STEP_STATUS_OPTIONS.find((opt) => opt.value === status)?.label ?? status;
}

export function getStepStatusBadgeVariant(
  status: RecruitmentStageStatus,
): 'default' | 'secondary' | 'accent' | 'destructive' | 'outline' {
  switch (status) {
    case 'completed':
      return 'default';
    case 'scheduled':
    case 'in_progress':
      return 'accent';
    case 'pending':
    case 'skipped':
      return 'secondary';
    case 'declined':
      return 'destructive';
    case 'locked':
    default:
      return 'outline';
  }
}

export function isoToManilaDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function manilaDateTimeLocalToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(`${trimmed}:00+08:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
