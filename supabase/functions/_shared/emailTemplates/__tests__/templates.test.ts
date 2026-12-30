import { assertEquals } from '@std/assert';

import {
  EMAIL_TEMPLATE_CONTRACTS,
  buildApprovalOutcomeEmail,
  buildApprovalReviewEmail,
  buildLongLeaveNotificationEmail,
  buildRecruitmentActivityReminderEmail,
  buildRecruitmentCoachReminderEmail,
  buildRecruitmentDeploymentEmail,
  buildRecruitmentReceivedEmail,
  buildRecruitmentStageUpdateEmail,
  buildRecruitmentUpcomingDigestEmail,
  buildUpcomingSundayForecastEmail,
  formatUpcomingDeficitSummaryHtml,
  renderBaseEmailLayout,
} from '../index.ts';

Deno.test('renderBaseEmailLayout renders title, body, and CTA button', () => {
  const html = renderBaseEmailLayout({
    title: 'Test Notification',
    heading: 'Attention Required',
    bodyHtml: '<p>Important content here</p>',
    ctaButton: {
      label: 'View Action',
      url: 'https://welcomehub.app/test',
    },
    footerNotice: 'Test Footer',
  });

  assertEquals(html.includes('Test Notification'), true);
  assertEquals(html.includes('Attention Required'), true);
  assertEquals(html.includes('Important content here'), true);
  assertEquals(html.includes('View Action →'), true);
  assertEquals(html.match(/background-color:#1ca0b3/g)?.length, 1);
  const ctaHrefMatch = html.match(/href="([^"]+)"/);
  assertEquals(ctaHrefMatch?.[1], 'https://welcomehub.app/test');
  assertEquals(html.includes('Test Footer'), true);
});

Deno.test('buildApprovalReviewEmail formats subject, details, and review link', () => {
  const result = buildApprovalReviewEmail({
    subjectTitle: 'Volunteer Leave - Test Person',
    heading: 'Volunteer Approval Required',
    description: 'Please review the following details:',
    details: [
      { label: 'Volunteer', value: 'Test Person' },
      { label: 'Dates', value: '2026-11-01 to 2026-11-29' },
    ],
    reviewUrl: 'https://welcomehub.app/approvals/review/test-token-123',
  });

  assertEquals(result.subject, '[Approval Required] Volunteer Leave - Test Person');
  assertEquals(result.html.includes('Volunteer Approval Required'), true);
  assertEquals(result.html.includes('Test Person'), true);
  assertEquals(result.html.includes('2026-11-01 to 2026-11-29'), true);
  const reviewHrefMatch = result.html.match(/href="([^"]+)"/);
  assertEquals(reviewHrefMatch?.[1], 'https://welcomehub.app/approvals/review/test-token-123');
  assertEquals(result.text.includes('Volunteer: Test Person'), true);
  const reviewUrlInText = result.text.match(/https:\/\/[^\s]+/)?.[0];
  assertEquals(reviewUrlInText, 'https://welcomehub.app/approvals/review/test-token-123');
});

Deno.test('buildApprovalOutcomeEmail formats approved decision with green theme', () => {
  const result = buildApprovalOutcomeEmail({
    title: 'Long Leave',
    requesterName: 'Test Volunteer',
    decision: 'approved',
    notes: 'Approved by team lead',
  });

  assertEquals(result.subject, 'Your request for "Long Leave" has been Approved');
  assertEquals(result.html.includes('Request Approved'), true);
  assertEquals(result.html.includes('Hello Test Volunteer,'), true);
  assertEquals(result.html.includes('approved'), true);
  assertEquals(result.html.includes('Approved by team lead'), true);
  assertEquals(result.html.includes('#059669'), true);
  assertEquals(result.text.includes('approved'), true);
  assertEquals(result.text.includes('Approved by team lead'), true);
});

Deno.test('buildApprovalOutcomeEmail formats rejected decision with red theme', () => {
  const result = buildApprovalOutcomeEmail({
    title: 'Form Submission',
    requesterName: 'Test Requester',
    decision: 'rejected',
    notes: 'Incomplete information',
  });

  assertEquals(result.subject, 'Your request for "Form Submission" has been Declined');
  assertEquals(result.html.includes('Request Declined'), true);
  assertEquals(result.html.includes('Hello Test Requester,'), true);
  assertEquals(result.html.includes('declined'), true);
  assertEquals(result.html.includes('Incomplete information'), true);
  assertEquals(result.html.includes('#e11d48'), true);
  assertEquals(result.text.includes('declined'), true);
  assertEquals(result.text.includes('Incomplete information'), true);
});

Deno.test(
  'buildRecruitmentReceivedEmail formats application received email with tracking link',
  () => {
    const result = buildRecruitmentReceivedEmail({
      firstName: 'Bryan',
      fullName: 'Bryan Daniel G. Paredes',
      desiredRole: 'IMT Support',
      trackingUrl: 'https://welcomehub.app/recruitment?token=test-token-xyz',
    });

    assertEquals(result.subject, 'Welcome Center Volunteer Application Received');
    assertEquals(result.html.includes('Application Received'), true);
    assertEquals(result.html.includes('Bryan'), true);
    assertEquals(result.html.includes('Bryan Daniel G. Paredes'), true);
    assertEquals(result.html.includes('IMT Support'), true);
    assertEquals(
      result.html.includes('https://welcomehub.app/recruitment?token=test-token-xyz'),
      true,
    );
    assertEquals(result.html.includes('Track My Application'), true);
    assertEquals(result.text.includes('Bryan Daniel G. Paredes'), true);
    assertEquals(
      result.text.includes('https://welcomehub.app/recruitment?token=test-token-xyz'),
      true,
    );
  },
);

Deno.test('buildLongLeaveNotificationEmail formats request details and approvals CTA', () => {
  const result = buildLongLeaveNotificationEmail({
    requesterName: 'Juan Dela Cruz',
    memberId: 'WC-001',
    startDate: '2026-11-01',
    endDate: '2026-11-29',
    services: ['9:00 AM', '11:30 AM'],
    reason: 'Family travel',
    approvalsUrl: 'https://welcomehub.app/admin/approvals',
  });

  assertEquals(result.subject, 'Long Leave Request - Juan Dela Cruz');
  assertEquals(result.html.includes('New Long Leave Request'), true);
  assertEquals(result.html.includes('Juan Dela Cruz (WC-001)'), true);
  assertEquals(result.html.includes('2026-11-01 to 2026-11-29'), true);
  assertEquals(result.html.includes('9:00 AM, 11:30 AM'), true);
  assertEquals(result.html.includes('Family travel'), true);
  const approvalsHrefMatch = result.html.match(/href="([^"]+)"/);
  assertEquals(approvalsHrefMatch === null, false);
  const approvalsUrl = new URL(approvalsHrefMatch![1]);
  assertEquals(approvalsUrl.origin, 'https://welcomehub.app');
  assertEquals(approvalsUrl.pathname, '/admin/approvals');
  assertEquals(result.text.includes('Reason: Family travel'), true);
});

Deno.test('buildRecruitmentStageUpdateEmail formats stage update and tracking link', () => {
  const result = buildRecruitmentStageUpdateEmail({
    applicantName: 'Maria Santos',
    title: 'Interview Scheduled',
    message: 'Your interview is scheduled for Sunday at 11:00 AM.',
    trackingUrl: 'https://welcomehub.app/recruitment',
  });

  assertEquals(result.subject, 'Interview Scheduled');
  assertEquals(result.html.includes('Hello Maria Santos,'), true);
  assertEquals(result.html.includes('Your interview is scheduled for Sunday at 11:00 AM.'), true);
  const trackingHrefMatch = result.html.match(/href="([^"]+)"/);
  assertEquals(trackingHrefMatch?.[1], 'https://welcomehub.app/recruitment');
  assertEquals(result.text.includes('Hello Maria Santos,'), true);
});

Deno.test('buildRecruitmentDeploymentEmail formats welcome message, role, and member ID', () => {
  const result = buildRecruitmentDeploymentEmail({
    applicantName: 'Pedro Reyes',
    role: 'Usher',
    memberId: 'WC-999',
    profileUrl: 'https://welcomehub.app/profile',
  });

  assertEquals(result.subject, 'Welcome to the Welcome Center team');
  assertEquals(result.html.includes('Welcome, Pedro Reyes!'), true);
  assertEquals(result.html.includes('Usher'), true);
  assertEquals(result.html.includes('WC-999'), true);
  const profileHrefMatch = result.html.match(/href="([^"]+)"/);
  assertEquals(profileHrefMatch?.[1], 'https://welcomehub.app/profile');
  assertEquals(result.text.includes('Your member ID is WC-999.'), true);
});

Deno.test(
  'buildUpcomingSundayForecastEmail formats per-slot forecast, deficits, and highlights',
  () => {
    const result = buildUpcomingSundayForecastEmail({
      sundayDate: '2026-12-20',
      ordinalLabel: '3rd Sunday',
      overallTurnupRate: 78,
      totalScheduled: 120,
      totalExcused: 8,
      totalExpected: 87.4,
      slots: [
        {
          slot: '9AM',
          slotLabel: '9:00 AM',
          scheduled: 45,
          excused: 3,
          activePool: 42,
          expectedTurnup: 33.2,
          expectedTurnupPct: 79,
          solidCount: 30,
          moderateCount: 8,
          atRiskCount: 4,
          volunteers: [
            { fullName: 'Ana Cruz', role: 'OIC', confidenceTier: 'Regular', isExcused: false },
            {
              fullName: 'Liza Reyes',
              role: 'Prayer Coach',
              confidenceTier: 'Occasional',
              isExcused: false,
            },
            {
              fullName: 'Paolo Mendoza',
              role: 'Prayer Coach',
              confidenceTier: 'Infrequent',
              isExcused: false,
            },
            {
              fullName: 'Juan Dela Cruz',
              role: 'Usher',
              confidenceTier: 'Excused',
              isExcused: true,
            },
          ],
        },
      ],
      roleDeficits: [
        {
          slot: '9AM',
          slotLabel: '9:00 AM',
          role: 'Usher',
          target: 17,
          expectedTurnup: 14,
          deficit: 3,
        },
      ],
      summary: 'Strong coverage expected overall with minor Usher gap at 9:00 AM.',
      keyHighlights: ['Recruit 3 walk-in Ushers for 9:00 AM.'],
      actionUrl: 'https://welcomehub.app/admin/hub-calendar?date=2026-12-20',
    });

    assertEquals(result.subject, 'Upcoming Sunday Schedule & Forecast (2026-12-20)');
    assertEquals(result.html.includes('2026-12-20 · 3rd Sunday'), true);
    assertEquals(result.html.includes('9:00 AM'), true);
    assertEquals(result.html.includes('Usher'), true);
    assertEquals(result.html.includes('Needs 3'), true);
    assertEquals(result.html.includes('1 role &middot; 3 needed'), true);
    assertEquals(result.html.includes('Recruit 3 walk-in Ushers for 9:00 AM.'), true);
    assertEquals(/<ul\b[^>]*>\s*<ul\b/i.test(result.html), false);
    assertEquals(result.html.includes('Ana Cruz'), true);
    assertEquals(result.html.includes('Liza Reyes'), true);
    assertEquals(result.html.includes('Paolo Mendoza'), true);
    assertEquals(result.html.includes('Juan Dela Cruz'), true);
    assertEquals(result.html.includes('Excused'), true);
    assertEquals(result.html.includes('Legend:'), true);
    assertEquals(result.html.includes('title="Regular"'), true);
    assertEquals(result.html.includes('title="Occasional"'), true);
    assertEquals(result.html.includes('title="Infrequent"'), true);
    assertEquals(result.html.includes('background-color:#10b981'), true);
    assertEquals(result.html.includes('background-color:#f59e0b'), true);
    assertEquals(result.html.includes('background-color:#f43f5e'), true);
    assertEquals(result.html.includes('Solid'), false);
    assertEquals(result.html.includes('Moderate'), false);
    assertEquals(result.html.includes('At Risk'), false);
    assertEquals(
      result.html.includes('https://welcomehub.app/admin/hub-calendar?date=2026-12-20'),
      true,
    );
    assertEquals(
      result.text.includes('9:00 AM:\n  - Usher: needs 3 more (expected ~14 / target 17)'),
      true,
    );
    assertEquals(result.text.includes('Regular 30, Occasional 8, Infrequent 4'), true);
    assertEquals(result.text.includes('[OIC] Ana Cruz (Regular)'), true);
    assertEquals(result.text.includes('[Prayer Coach] Liza Reyes (Occasional)'), true);
    assertEquals(result.text.includes('[Prayer Coach] Paolo Mendoza (Infrequent)'), true);
    assertEquals(result.text.includes('[Usher] Juan Dela Cruz (Excused)'), true);
  },
);

Deno.test(
  'formatUpcomingDeficitSummaryHtml groups by chronological slot and preserves role order',
  () => {
    const html = formatUpcomingDeficitSummaryHtml([
      {
        slot: '3PM',
        slotLabel: '3:00 PM',
        role: 'Usher',
        target: 19,
        expectedTurnup: 14,
        deficit: 5,
      },
      {
        slot: '9AM',
        slotLabel: '9:00 AM',
        role: 'Usher',
        target: 17,
        expectedTurnup: 14,
        deficit: 3,
      },
      {
        slot: '12NN',
        slotLabel: '12:00 NN',
        role: 'Prayer Coach',
        target: 40,
        expectedTurnup: 32,
        deficit: 8,
      },
      {
        slot: '9AM',
        slotLabel: '9:00 AM',
        role: 'Prayer Coach',
        target: 50,
        expectedTurnup: 40,
        deficit: 10,
      },
      {
        slot: '12NN',
        slotLabel: '12:00 NN',
        role: 'VMT Support',
        target: 2,
        expectedTurnup: 2,
        deficit: 0,
      },
    ]);

    const idx9am = html.indexOf('9:00 AM');
    const idx12nn = html.indexOf('12:00 NN');
    const idx3pm = html.indexOf('3:00 PM');
    assertEquals(idx9am >= 0 && idx12nn > idx9am && idx3pm > idx12nn, true);

    // Within 9:00 AM, incoming role order (Usher before Prayer Coach) is preserved even though Prayer Coach has a larger deficit
    const slot9amSegment = html.slice(idx9am, idx12nn);
    assertEquals(slot9amSegment.includes('2 roles &middot; 13 needed'), true);
    assertEquals(slot9amSegment.indexOf('Usher') < slot9amSegment.indexOf('Prayer Coach'), true);
    assertEquals(slot9amSegment.includes('Needs 3'), true);
    assertEquals(slot9amSegment.includes('Needs 10'), true);
    assertEquals(html.includes('VMT Support'), false);

    const allClearHtml = formatUpcomingDeficitSummaryHtml([]);
    assertEquals(
      allClearHtml.includes('All tracked roles meet their projected staffing targets'),
      true,
    );
  },
);

Deno.test(
  'EMAIL_TEMPLATE_CONTRACTS matches email-templates/<slug>.html files and Mustache tags',
  async () => {
    const templatesDir = new URL('../../../../../email-templates/', import.meta.url);

    for (const contract of Object.values(EMAIL_TEMPLATE_CONTRACTS)) {
      if (!contract.htmlFile) continue;

      assertEquals(
        contract.htmlFile,
        `${contract.slug}.html`,
        `HTML filename must match slug for ${contract.slug}`,
      );

      const fileUrl = new URL(contract.htmlFile, templatesDir);
      const html = await Deno.readTextFile(fileUrl);

      const tagMatches = html.matchAll(/\{\{\{?[#/^]?\s*([a-zA-Z0-9_.-]+)\s*\}?\}\}/g);
      const allowed = new Set(contract.variables);
      const unknownTags = new Set<string>();

      for (const match of tagMatches) {
        const tag = match[1];
        if (tag && !allowed.has(tag)) {
          unknownTags.add(tag);
        }
      }

      assertEquals(
        Array.from(unknownTags),
        [],
        `Undeclared Mustache tags in email-templates/${contract.htmlFile}`,
      );
      assertEquals(
        /<\/a>\s*<a\b/i.test(html),
        false,
        `email-templates/${contract.htmlFile} must not split CTA text and arrow into adjacent <a> tags`,
      );
      assertEquals(
        /\{\{[#/^]/.test(html),
        false,
        `email-templates/${contract.htmlFile} must not use Mustache section blocks ({{#...}} / {{/...}} / {{^...}}), which Resend renders as literal text`,
      );
      assertEquals(
        /<ul\b[^>]*>\s*\{\{\{?\s*key_highlights_html\s*\}?\}\}/i.test(html),
        false,
        `email-templates/${contract.htmlFile} must not wrap key_highlights_html inside a <ul> (formatKeyHighlightsHtml already returns a <ul>)`,
      );
    }
  },
);

Deno.test('buildRecruitmentActivityReminderEmail renders session details and CTA', () => {
  const result = buildRecruitmentActivityReminderEmail({
    applicantName: 'Juan Dela Cruz',
    stepLabel: 'Interview',
    activityDate: 'Sunday, January 3, 2027',
    activityTime: '9:00 AM',
    role: 'Prayer Coach',
    coachName: 'Pastor Joel',
    trackingUrl: 'https://welcomehub.app/recruitment',
  });

  assertEquals(result.subject, 'Reminder: Upcoming Interview on Sunday, January 3, 2027');
  assertEquals(result.html.includes('Juan Dela Cruz'), true);
  assertEquals(result.html.includes('Interview'), true);
  assertEquals(result.html.includes('9:00 AM'), true);
  assertEquals(result.html.includes('Pastor Joel'), true);
  assertEquals(
    result.text.includes('Track your application: https://welcomehub.app/recruitment'),
    true,
  );
});

Deno.test('buildRecruitmentCoachReminderEmail consolidates multiple assigned sessions', () => {
  const result = buildRecruitmentCoachReminderEmail({
    coachName: 'Pastor Joel',
    sundayDate: '2027-01-03',
    sundayLabel: 'Sunday, January 3, 2027',
    sessions: [
      {
        stepLabel: 'Interview',
        timeLabel: '9:00 AM',
        applicantName: 'Juan Dela Cruz',
        role: 'Prayer Coach',
      },
      {
        stepLabel: 'Orientation',
        timeLabel: '11:00 AM',
        applicantName: 'Maria Clara',
        role: 'Usher',
      },
    ],
    actionUrl: 'https://welcomehub.app/',
  });

  assertEquals(result.subject, 'Reminder: 2 Recruitment Sessions on Sunday, January 3, 2027');
  assertEquals(result.html.includes('Pastor Joel'), true);
  assertEquals(result.html.includes('Juan Dela Cruz'), true);
  assertEquals(result.html.includes('Maria Clara'), true);
  assertEquals(result.html.includes('Open Welcome Hub'), true);
  assertEquals(result.text.includes('9:00 AM | Interview | Juan Dela Cruz (Prayer Coach)'), true);
  assertEquals(result.text.includes('Open Welcome Hub: https://welcomehub.app/'), true);
});

Deno.test(
  'buildRecruitmentCoachReminderEmail renders escaped inline Hub AI Prep Brief with up to 3 highlights',
  () => {
    const result = buildRecruitmentCoachReminderEmail({
      coachName: 'Pastor Joel',
      sundayDate: '2027-01-03',
      sundayLabel: 'Sunday, January 3, 2027',
      sessions: [
        {
          stepLabel: 'Interview',
          timeLabel: '9:00 AM',
          applicantName: 'Juan Dela Cruz',
          role: 'Prayer Coach',
          aiBrief: {
            label: 'Hub AI Interview Prep Brief',
            summary: 'Ready for interview & <script>alert(1)</script> check.',
            highlights: ['Point 1', 'Point 2', 'Point 3', 'Point 4 should be omitted'],
          },
        },
      ],
      actionUrl: 'https://welcomehub.app/',
    });

    assertEquals(result.html.includes('Hub AI Interview Prep Brief'), true);
    assertEquals(
      result.html.includes(
        'Ready for interview &amp; &lt;script&gt;alert(1)&lt;/script&gt; check.',
      ),
      true,
    );
    assertEquals(result.html.includes('<script>'), false);
    assertEquals(result.html.includes('Point 1'), true);
    assertEquals(result.html.includes('Point 3'), true);
    assertEquals(result.html.includes('Point 4 should be omitted'), false);
  },
);

Deno.test('buildRecruitmentUpcomingDigestEmail renders summary counts and unassigned alert', () => {
  const result = buildRecruitmentUpcomingDigestEmail({
    sundayDate: '2027-01-03',
    sundayLabel: 'Sunday, January 3, 2027',
    sessions: [
      {
        stepNumber: 2,
        stepLabel: 'Interview',
        timeLabel: '9:00 AM',
        applicantName: 'Juan Dela Cruz',
        role: 'Prayer Coach',
        coachName: 'Pastor Joel',
      },
      {
        stepNumber: 4,
        stepLabel: 'Observation',
        timeLabel: '12:00 PM',
        applicantName: 'Pedro Penduko',
        role: 'Backroom Support',
        coachName: null,
      },
    ],
    stepCounts: [
      { stepLabel: 'Interview', count: 1 },
      { stepLabel: 'Observation', count: 1 },
    ],
    unassignedCount: 1,
    actionUrl: 'https://welcomehub.app/admin/hub-calendar?date=2027-01-03',
  });

  assertEquals(result.subject, 'Upcoming Recruitment Activities (Sunday, January 3, 2027)');
  assertEquals(result.html.includes('Action needed:'), true);
  assertEquals(result.html.includes('Unassigned'), true);
  assertEquals(result.html.includes('Interview: 1'), true);
  assertEquals(result.html.includes('1 session</span>'), true);
  assertEquals(result.text.includes('Interview (1):'), true);
  assertEquals(result.text.includes('Observation (1):'), true);
  assertEquals(
    result.text.includes('Action needed: 1 session(s) have no assigned coach yet.'),
    true,
  );
});
