import { type MyRecruitmentAssignment, RECRUITMENT_STEPS } from '@/lib/domain/recruitment';

export function formatPersonDisplayName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const hasLower = /[a-z]/.test(trimmed);
  const hasUpper = /[A-Z]/.test(trimmed);
  if (hasLower && hasUpper) {
    return trimmed;
  }
  return trimmed
    .toLowerCase()
    .replace(
      /(^|[\s'-])([a-z])/g,
      (_match, sep: string, char: string) => `${sep}${char.toUpperCase()}`,
    );
}

export function getAssignmentStepMeta(stepNumber: number) {
  return RECRUITMENT_STEPS.find((step) => step.stepNumber === stepNumber);
}

export function formatAssignmentDateTime(isoString: string | null): string {
  if (!isoString) return 'Not yet scheduled';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Manila',
    });
  } catch {
    return isoString;
  }
}

export function getAssignmentStatusBadge(assignment: MyRecruitmentAssignment): {
  label: string;
  variant: 'default' | 'secondary' | 'accent' | 'destructive' | 'outline';
} {
  if (assignment.assignment_bucket === 'completed') {
    return { label: 'Completed', variant: 'secondary' };
  }
  if (assignment.transaction_status === 'in_progress') {
    return { label: 'In Progress', variant: 'accent' };
  }
  if (assignment.transaction_status === 'scheduled') {
    return { label: 'Scheduled', variant: 'default' };
  }
  return { label: 'Pending', variant: 'outline' };
}
