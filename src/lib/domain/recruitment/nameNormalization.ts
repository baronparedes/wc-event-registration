import type {
  ApplicantRecruitmentView,
  BatchCompletableApplicant,
  EligibleOrientationApplicant,
  EndorsementRecord,
  MyRecruitmentAssignment,
  RecruiterNote,
  RecruitmentApplication,
  RecruitmentEvaluationSheet,
  RecruitmentInterviewSheet,
  RecruitmentPipelineTransaction,
  ReviewerUserItem,
} from './types';

const ROMAN_NUMERAL_SUFFIX = /^(ii|iii|iv|vi|vii|viii|ix)$/i;

const ENDORSEMENT_NAME_KEYS = ['leader_full_name', 'endorser_name', 'dgroup_leader_name'] as const;

/**
 * Normalizes a person's name into Smart Title Case regardless of backend casing:
 * - "JUAN DELA CRUZ" -> "Juan Dela Cruz"
 * - "juan dela cruz" -> "Juan Dela Cruz"
 * - "ANNE-MARIE O'CONNOR" -> "Anne-Marie O'Connor"
 * - "JUAN DELA CRUZ III" -> "Juan Dela Cruz III"
 * - "NIÑO PEÑA" -> "Niño Peña"
 */
export function normalizePersonName(name: string): string {
  if (typeof name !== 'string') return '';
  const collapsed = name.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  return collapsed
    .split(' ')
    .map((token) => {
      if (ROMAN_NUMERAL_SUFFIX.test(token)) {
        return token.toUpperCase();
      }
      return token
        .toLowerCase()
        .replace(
          /(^|[-'’./(])(\p{L})/gu,
          (_, sep: string, char: string) => sep + char.toUpperCase(),
        );
    })
    .join(' ');
}

export function normalizeNullablePersonName(name: string | null): string | null {
  if (name === null) return null;
  return normalizePersonName(name);
}

export function normalizeAttestationAnswerNames(
  answers: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!answers) return null;

  let changed = false;
  const next: Record<string, unknown> = { ...answers };

  for (const key of ENDORSEMENT_NAME_KEYS) {
    const val = next[key];
    if (typeof val === 'string') {
      const normalized = normalizePersonName(val);
      if (normalized !== val) {
        next[key] = normalized;
        changed = true;
      }
    }
  }

  return changed ? next : answers;
}

export function normalizeRecruitmentApplication(
  application: RecruitmentApplication,
): RecruitmentApplication {
  return {
    ...application,
    first_name: normalizePersonName(application.first_name),
    middle_name: normalizeNullablePersonName(application.middle_name),
    last_name: normalizePersonName(application.last_name),
    full_name: normalizePersonName(application.full_name),
    nickname: normalizePersonName(application.nickname),
    emergency_contact: {
      ...application.emergency_contact,
      name: normalizePersonName(application.emergency_contact.name),
    },
    dgroup_info: {
      ...application.dgroup_info,
      leader_name: normalizePersonName(application.dgroup_info.leader_name),
    },
  };
}

export function normalizeApplicantRecruitmentView(
  view: ApplicantRecruitmentView,
): ApplicantRecruitmentView {
  return {
    ...view,
    first_name: normalizePersonName(view.first_name),
    last_name: normalizePersonName(view.last_name),
    full_name: normalizePersonName(view.full_name),
    nickname: normalizePersonName(view.nickname),
    dgroup_leader_name: normalizePersonName(view.dgroup_leader_name),
    transactions: view.transactions.map((tx) => ({
      ...tx,
      assigned_reviewer_name: normalizeNullablePersonName(tx.assigned_reviewer_name),
    })),
  };
}

export function normalizeRecruitmentPipelineTransaction(
  tx: RecruitmentPipelineTransaction,
): RecruitmentPipelineTransaction {
  return {
    ...tx,
    assigned_reviewer_name: normalizeNullablePersonName(tx.assigned_reviewer_name),
  };
}

export function normalizeRecruiterNote(note: RecruiterNote): RecruiterNote {
  return {
    ...note,
    author_name: normalizePersonName(note.author_name),
  };
}

export function normalizeRecruitmentInterviewSheet(
  sheet: RecruitmentInterviewSheet,
): RecruitmentInterviewSheet {
  return {
    ...sheet,
    interviewer_name: normalizePersonName(sheet.interviewer_name),
  };
}

export function normalizeRecruitmentEvaluationSheet(
  sheet: RecruitmentEvaluationSheet,
): RecruitmentEvaluationSheet {
  return {
    ...sheet,
    evaluator_name: normalizePersonName(sheet.evaluator_name),
  };
}

export function normalizeEndorsementRecord(record: EndorsementRecord): EndorsementRecord {
  if (!record.attestation_answers) return record;
  return {
    ...record,
    attestation_answers: normalizeAttestationAnswerNames(record.attestation_answers),
  };
}

export function normalizeReviewerUser(user: ReviewerUserItem): ReviewerUserItem {
  const fullName = normalizePersonName(user.full_name);
  const nickname = normalizeNullablePersonName(user.nickname);
  return {
    ...user,
    name: nickname ? `${fullName} (${nickname})` : fullName,
    full_name: fullName,
    nickname,
  };
}

export function normalizeEligibleOrientationApplicant(
  applicant: EligibleOrientationApplicant,
): EligibleOrientationApplicant {
  return {
    ...applicant,
    full_name: normalizePersonName(applicant.full_name),
    nickname: normalizePersonName(applicant.nickname),
    existingOrientationSchedule: applicant.existingOrientationSchedule
      ? {
          ...applicant.existingOrientationSchedule,
          assignedReviewerName: normalizeNullablePersonName(
            applicant.existingOrientationSchedule.assignedReviewerName,
          ),
        }
      : null,
  };
}

export function normalizeBatchCompletableApplicant(
  applicant: BatchCompletableApplicant,
): BatchCompletableApplicant {
  return {
    ...applicant,
    full_name: normalizePersonName(applicant.full_name),
    nickname: normalizePersonName(applicant.nickname),
    scheduledSession: {
      ...applicant.scheduledSession,
      assignedReviewerName: normalizeNullablePersonName(
        applicant.scheduledSession.assignedReviewerName,
      ),
    },
  };
}

export function normalizeMyRecruitmentAssignment(
  assignment: MyRecruitmentAssignment,
): MyRecruitmentAssignment {
  const next: MyRecruitmentAssignment = { ...assignment };
  if (typeof next.applicant_full_name === 'string') {
    next.applicant_full_name = normalizePersonName(next.applicant_full_name);
  }
  if (typeof next.applicant_nickname === 'string') {
    next.applicant_nickname = normalizePersonName(next.applicant_nickname);
  }
  if (typeof next.assigned_reviewer_name === 'string') {
    next.assigned_reviewer_name = normalizePersonName(next.assigned_reviewer_name);
  }
  return next;
}
