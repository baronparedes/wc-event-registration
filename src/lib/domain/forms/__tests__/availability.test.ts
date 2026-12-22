import { describe, expect, it } from 'vitest';

import { getFormSubmissionAvailability, isFormSubmissionOpenNow } from '../availability';

describe('form submission availability', () => {
  const nowMs = Date.parse('2026-10-15T12:00:00.000Z');

  it('returns not_published when form is null, draft, or archived', () => {
    expect(getFormSubmissionAvailability(null, nowMs)).toEqual({
      status: 'unavailable',
      reason: 'not_published',
    });
    expect(
      getFormSubmissionAvailability(
        { status: 'draft', submission_opens_at: null, submission_closes_at: null },
        nowMs,
      ),
    ).toEqual({
      status: 'unavailable',
      reason: 'not_published',
    });
    expect(
      getFormSubmissionAvailability(
        { status: 'archived', submission_opens_at: null, submission_closes_at: null },
        nowMs,
      ),
    ).toEqual({
      status: 'unavailable',
      reason: 'not_published',
    });
  });

  it('returns open when published and no window dates are set', () => {
    const form = {
      status: 'published' as const,
      submission_opens_at: null,
      submission_closes_at: null,
    };
    expect(getFormSubmissionAvailability(form, nowMs)).toEqual({ status: 'open' });
    expect(isFormSubmissionOpenNow(form, nowMs)).toBe(true);
  });

  it('returns not_open_yet when current time is before submission_opens_at', () => {
    const form = {
      status: 'published' as const,
      submission_opens_at: '2026-10-16T00:00:00.000Z',
      submission_closes_at: '2026-10-20T00:00:00.000Z',
    };
    expect(getFormSubmissionAvailability(form, nowMs)).toEqual({
      status: 'unavailable',
      reason: 'not_open_yet',
    });
    expect(isFormSubmissionOpenNow(form, nowMs)).toBe(false);
  });

  it('returns open when current time is at or after submission_opens_at and before submission_closes_at', () => {
    const form = {
      status: 'published' as const,
      submission_opens_at: '2026-10-15T12:00:00.000Z',
      submission_closes_at: '2026-10-20T00:00:00.000Z',
    };
    expect(getFormSubmissionAvailability(form, nowMs)).toEqual({ status: 'open' });
    expect(isFormSubmissionOpenNow(form, nowMs)).toBe(true);
  });

  it('returns closed when current time is at or after submission_closes_at', () => {
    const form = {
      status: 'published' as const,
      submission_opens_at: '2026-10-01T00:00:00.000Z',
      submission_closes_at: '2026-10-15T12:00:00.000Z',
    };
    expect(getFormSubmissionAvailability(form, nowMs)).toEqual({
      status: 'unavailable',
      reason: 'closed',
    });
    expect(isFormSubmissionOpenNow(form, nowMs)).toBe(false);
  });

  it('supports open-only and close-only windows', () => {
    expect(
      isFormSubmissionOpenNow(
        {
          status: 'published',
          submission_opens_at: '2026-10-10T00:00:00.000Z',
          submission_closes_at: null,
        },
        nowMs,
      ),
    ).toBe(true);
    expect(
      isFormSubmissionOpenNow(
        {
          status: 'published',
          submission_opens_at: null,
          submission_closes_at: '2026-10-10T00:00:00.000Z',
        },
        nowMs,
      ),
    ).toBe(false);
  });
});
