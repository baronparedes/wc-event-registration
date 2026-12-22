export interface FormSubmissionWindow {
  submission_opens_at?: string | null;
  submission_closes_at?: string | null;
}

export type FormSubmissionWindowStatus = 'open' | 'not_open_yet' | 'closed';

export function getFormSubmissionWindowStatus(
  form: FormSubmissionWindow,
  nowMs: number = Date.now(),
): FormSubmissionWindowStatus {
  const opensAt = form.submission_opens_at ? Date.parse(form.submission_opens_at) : null;
  const closesAt = form.submission_closes_at ? Date.parse(form.submission_closes_at) : null;

  if (opensAt !== null && Number.isFinite(opensAt) && nowMs < opensAt) {
    return 'not_open_yet';
  }

  if (closesAt !== null && Number.isFinite(closesAt) && nowMs >= closesAt) {
    return 'closed';
  }

  return 'open';
}

export function isFormSubmissionOpenNow(
  form: FormSubmissionWindow,
  nowMs: number = Date.now(),
): boolean {
  return getFormSubmissionWindowStatus(form, nowMs) === 'open';
}
