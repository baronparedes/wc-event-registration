import { assertEquals } from '@std/assert';

import { getFormSubmissionWindowStatus, isFormSubmissionOpenNow } from '../formAvailability.ts';

Deno.test('formAvailability treats null window bounds as open', () => {
  const now = Date.parse('2026-10-15T12:00:00.000Z');
  assertEquals(
    getFormSubmissionWindowStatus({ submission_opens_at: null, submission_closes_at: null }, now),
    'open',
  );
  assertEquals(
    isFormSubmissionOpenNow({ submission_opens_at: null, submission_closes_at: null }, now),
    true,
  );
});

Deno.test('formAvailability returns not_open_yet before submission_opens_at', () => {
  const now = Date.parse('2026-10-15T12:00:00.000Z');
  assertEquals(
    getFormSubmissionWindowStatus(
      {
        submission_opens_at: '2026-10-15T12:00:01.000Z',
        submission_closes_at: '2026-10-20T00:00:00.000Z',
      },
      now,
    ),
    'not_open_yet',
  );
});

Deno.test('formAvailability returns closed at or after submission_closes_at', () => {
  const now = Date.parse('2026-10-15T12:00:00.000Z');
  assertEquals(
    getFormSubmissionWindowStatus(
      {
        submission_opens_at: '2026-10-01T00:00:00.000Z',
        submission_closes_at: '2026-10-15T12:00:00.000Z',
      },
      now,
    ),
    'closed',
  );
});
