import { assertEquals } from '@std/assert';

import {
  EMAIL_TEMPLATE_CONTRACTS,
  buildApprovalOutcomeEmail,
  buildApprovalReviewEmail,
  buildLongLeaveNotificationEmail,
  buildRecruitmentDeploymentEmail,
  buildRecruitmentReceivedEmail,
  buildRecruitmentStageUpdateEmail,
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
    }
  },
);
