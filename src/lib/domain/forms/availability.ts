import type { AdminForm } from './types';

export type FormSubmissionAvailability =
  | { status: 'open' }
  | {
      status: 'unavailable';
      reason: 'not_published' | 'not_open_yet' | 'closed';
    };

export type FormWindowLike = Pick<
  AdminForm,
  'status' | 'submission_opens_at' | 'submission_closes_at'
>;

export function getFormSubmissionAvailability(
  form: FormWindowLike | null | undefined,
  nowMs: number = Date.now(),
): FormSubmissionAvailability {
  if (!form || form.status !== 'published') {
    return { status: 'unavailable', reason: 'not_published' };
  }

  const opensAt = form.submission_opens_at ? Date.parse(form.submission_opens_at) : null;
  const closesAt = form.submission_closes_at ? Date.parse(form.submission_closes_at) : null;

  if (opensAt !== null && Number.isFinite(opensAt) && nowMs < opensAt) {
    return { status: 'unavailable', reason: 'not_open_yet' };
  }

  if (closesAt !== null && Number.isFinite(closesAt) && nowMs >= closesAt) {
    return { status: 'unavailable', reason: 'closed' };
  }

  return { status: 'open' };
}

export function isFormSubmissionOpenNow(
  form: FormWindowLike | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  return getFormSubmissionAvailability(form, nowMs).status === 'open';
}
