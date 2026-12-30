export const RECRUITMENT_CATEGORIES = [
  'Men',
  'Women',
  'Singles',
  'Youth',
  'B1G',
  'NXTGen',
] as const;

export const RECRUITMENT_ROLES = [
  'Backroom Support',
  'IMT Support',
  'Prayer Coach',
  'Usher',
  'VMT Support',
] as const;

export const RECRUITMENT_SERVICE_SLOTS = ['9AM', '12NN', '3PM'] as const;

export const RECRUITMENT_STEPS = [
  {
    stepNumber: 1,
    key: 'register',
    title: 'Registration and Biblical Survey',
    shortLabel: 'Register',
    description: 'Submit applicant details and complete the Biblical Survey.',
    isRoleConditional: false,
  },
  {
    stepNumber: 2,
    key: 'interview',
    title: 'Interview',
    shortLabel: 'Interview',
    description: 'Meet with a Welcome Center interviewer.',
    isRoleConditional: false,
  },
  {
    stepNumber: 3,
    key: 'orientation',
    title: 'Orientation',
    shortLabel: 'Orientation',
    description: 'Complete Welcome Center operations orientation.',
    isRoleConditional: false,
  },
  {
    stepNumber: 4,
    key: 'observation',
    title: 'Observation',
    shortLabel: 'Observation',
    description: 'Shadow experienced Welcome Center volunteers.',
    isRoleConditional: false,
  },
  {
    stepNumber: 5,
    key: 'evaluation',
    title: 'Evaluation',
    shortLabel: 'Evaluation',
    description: 'Review readiness and coaching feedback.',
    isRoleConditional: false,
  },
  {
    stepNumber: 6,
    key: 'onboarding',
    title: 'Prayer Coach Onboarding',
    shortLabel: 'Onboarding',
    description: 'Serve one Sunday service as an Usher before Prayer Coach service.',
    isRoleConditional: true,
  },
  {
    stepNumber: 7,
    key: 'vmt_registration',
    title: 'CCF VMT Registration',
    shortLabel: 'VMT Registration',
    description: 'Register in the external CCF VMT database.',
    isRoleConditional: false,
  },
  {
    stepNumber: 8,
    key: 'rfid_releasing',
    title: 'RFID and Service Commitments',
    shortLabel: 'RFID Releasing',
    description: 'Confirm Sunday service commitments and receive an RFID tag.',
    isRoleConditional: false,
  },
  {
    stepNumber: 9,
    key: 'deployment',
    title: 'Deployment',
    shortLabel: 'Deployment',
    description: 'Promote the applicant to an active Welcome Center member.',
    isRoleConditional: false,
  },
] as const;

export function hasPrayerCoachRole(rawRole: string | null | undefined): boolean {
  if (!rawRole) return false;
  return rawRole
    .split(/[/,]+/)
    .map((part) => part.trim().toLowerCase())
    .some((part) => part === 'prayer coach');
}

export function hasUsherOrBackroomRole(rawRole: string | null | undefined): boolean {
  if (!rawRole) return false;
  return rawRole
    .split(/[/,]+/)
    .map((part) => part.trim().toLowerCase())
    .some((part) => part === 'usher' || part === 'backroom support');
}

export function formatDualRoleWithPrayerCoach(rawRole: string | null | undefined): string {
  const trimmed = rawRole?.trim() ?? '';
  if (!trimmed) return 'Prayer Coach';
  if (hasPrayerCoachRole(trimmed)) return trimmed;
  return `${trimmed} / Prayer Coach`;
}

export function isStepSkippedForRole(
  stepNumber: number,
  role: string | null | undefined,
  applicationType?: string | null,
  sourceMemberRole?: string | null,
): boolean {
  if (applicationType === 'reactivation_orientation') {
    return stepNumber !== 3 && stepNumber !== 9;
  }
  if (applicationType === 'role_upgrade') {
    if (stepNumber === 7 || stepNumber === 8) return true;
    if (stepNumber === 6) return hasUsherOrBackroomRole(sourceMemberRole);
    return false;
  }
  if (role === 'IMT Support') {
    return stepNumber === 4 || stepNumber === 5 || stepNumber === 6;
  }
  if (role === 'VMT Support') {
    return stepNumber === 5 || stepNumber === 6;
  }
  if (stepNumber === 6) {
    return role !== 'Prayer Coach';
  }
  return false;
}

export function doesRoleUseEvaluationForm(
  role: string | null | undefined,
  applicationType?: string | null,
): boolean {
  if (applicationType === 'reactivation_orientation') return false;
  if (applicationType === 'role_upgrade') return true;
  return role !== 'IMT Support' && role !== 'VMT Support';
}

export function getNextStepForRole(
  stepNumber: number,
  role: string | null | undefined,
  currentStep: number,
  orientationAlreadyCompleted: boolean,
  applicationType?: string | null,
  sourceMemberRole?: string | null,
): number {
  if (applicationType === 'role_upgrade') {
    if (stepNumber === 2) {
      return orientationAlreadyCompleted ? 4 : 3;
    }
    if (stepNumber === 3) {
      return currentStep === 2 ? 2 : 4;
    }
    if (stepNumber === 4) return 5;
    if (stepNumber === 5) {
      return hasUsherOrBackroomRole(sourceMemberRole) ? 9 : 6;
    }
    if (stepNumber === 6) return 9;
    return 9;
  }
  if (stepNumber === 2) {
    if (!orientationAlreadyCompleted) return 3;
    return role === 'IMT Support' ? 7 : 4;
  }
  if (stepNumber === 3) {
    if (applicationType === 'reactivation_orientation') return 9;
    if (currentStep === 2) return 2;
    return role === 'IMT Support' ? 7 : 4;
  }
  if (stepNumber === 4) {
    return role === 'VMT Support' ? 7 : 5;
  }
  if (stepNumber === 5) {
    return role === 'Prayer Coach' ? 6 : 7;
  }
  if (stepNumber === 6 || stepNumber === 7 || stepNumber === 8) {
    return stepNumber + 1;
  }
  return 9;
}
