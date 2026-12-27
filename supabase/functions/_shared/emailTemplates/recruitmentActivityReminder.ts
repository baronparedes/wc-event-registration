import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface RecruitmentActivityReminderEmailParams {
  applicantName: string;
  stepLabel: string;
  activityDate: string;
  activityTime: string;
  role: string;
  coachName: string;
  trackingUrl: string;
}

/**
 * Builds fallback subject, HTML, and text versions for an upcoming scheduled
 * recruitment activity reminder sent to an applicant.
 */
export function buildRecruitmentActivityReminderEmail(
  params: RecruitmentActivityReminderEmailParams,
): EmailTemplateOutput {
  const { applicantName, stepLabel, activityDate, activityTime, role, coachName, trackingUrl } =
    params;

  const title = `Reminder: Upcoming ${stepLabel} on ${activityDate}`;
  const message = `You have a scheduled ${stepLabel} session on ${activityDate} at ${activityTime} (${role}).`;

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box">
      <tbody>
        <tr>
          <td style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <p style="margin:0 0 10px 0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700">
              Upcoming Recruitment Session
            </p>
            <p style="margin:0 0 12px 0;font-size:0.95em;line-height:160%;color:#18181b">
              Hello ${escapeHtml(applicantName)},<br /><br />
              This is a friendly reminder of your upcoming recruitment activity with the Welcome Center Ministry.
            </p>
            <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;font-size:0.9em;color:#18181b">
              <tbody>
                <tr>
                  <td style="padding:4px 8px 4px 0;color:#71717a;font-weight:600;width:110px">Activity</td>
                  <td style="padding:4px 0;font-weight:600">${escapeHtml(stepLabel)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 8px 4px 0;color:#71717a;font-weight:600">Date</td>
                  <td style="padding:4px 0">${escapeHtml(activityDate)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 8px 4px 0;color:#71717a;font-weight:600">Time</td>
                  <td style="padding:4px 0">${escapeHtml(activityTime)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 8px 4px 0;color:#71717a;font-weight:600">Role</td>
                  <td style="padding:4px 0">${escapeHtml(role)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 8px 4px 0;color:#71717a;font-weight:600">Coach</td>
                  <td style="padding:4px 0">${escapeHtml(coachName)}</td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title,
    preheader: message,
    heading: `Upcoming ${stepLabel}`,
    subtitle: `${activityDate} · ${activityTime}`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Track My Application',
      url: trackingUrl,
    },
    footerNotice: "You're receiving this reminder from the Welcome Center recruitment team.",
  });

  const text = [
    `Hello ${applicantName},`,
    '',
    'This is a friendly reminder of your upcoming recruitment activity:',
    `- Activity: ${stepLabel}`,
    `- Date: ${activityDate}`,
    `- Time: ${activityTime}`,
    `- Role: ${role}`,
    `- Coach: ${coachName}`,
    '',
    `Track your application: ${trackingUrl}`,
    '',
    '---',
    'Welcome Hub',
  ].join('\n');

  return { subject: title, html, text };
}
