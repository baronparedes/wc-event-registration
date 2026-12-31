import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface RecruitmentAgentFollowUpEmailParams {
  applicantName: string;
  subject: string;
  messageBody: string;
  trackingUrl: string;
}

/**
 * Formats plain-text paragraphs into safe HTML paragraphs for Resend and fallback emails.
 */
export function formatFollowUpMessageHtml(messageBody: string): string {
  const paragraphs = messageBody
    .trim()
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return '';
  }

  return paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 12px 0;font-size:0.95em;line-height:160%;color:#18181b">${escapeHtml(p).replaceAll('\n', '<br />')}</p>`,
    )
    .join('');
}

/**
 * Builds fallback subject, HTML, and text versions for a recruitment follow-up
 * email approved via the Hub AI Recruitment Agent.
 */
export function buildRecruitmentAgentFollowUpEmail(
  params: RecruitmentAgentFollowUpEmailParams,
): EmailTemplateOutput {
  const { applicantName, subject, messageBody, trackingUrl } = params;
  const trimmedSubject = subject.trim() || 'Update on Your Welcome Center Application';
  const messageHtml = formatFollowUpMessageHtml(messageBody);
  const preheader = messageBody.trim().replace(/\s+/g, ' ').slice(0, 140);

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box">
      <tbody>
        <tr>
          <td style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <p style="margin:0 0 10px 0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700">
              Welcome Center Recruitment Update
            </p>
            <p style="margin:0 0 12px 0;font-size:0.95em;line-height:160%;color:#18181b">
              Hello ${escapeHtml(applicantName)},
            </p>
            ${messageHtml}
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title: trimmedSubject,
    preheader,
    heading: trimmedSubject,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Track My Application',
      url: trackingUrl,
    },
    footerNotice: "You're receiving this update from the Welcome Center recruitment team.",
  });

  const text = [
    `Hello ${applicantName},`,
    '',
    messageBody.trim(),
    '',
    `Track your application: ${trackingUrl}`,
    '',
    '---',
    'Welcome Hub',
  ].join('\n');

  return { subject: trimmedSubject, html, text };
}
