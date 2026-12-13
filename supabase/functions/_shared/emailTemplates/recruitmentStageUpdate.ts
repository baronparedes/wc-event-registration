import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface RecruitmentStageUpdateEmailParams {
  applicantName: string;
  title: string;
  message: string;
  trackingUrl: string;
}

/**
 * Builds fallback subject, HTML, and text versions for recruitment stage updates
 * sent to applicants (used when no custom Resend template ID is configured).
 */
export function buildRecruitmentStageUpdateEmail(
  params: RecruitmentStageUpdateEmailParams,
): EmailTemplateOutput {
  const { applicantName, title, message, trackingUrl } = params;

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Application Update</p>
            </div>
            <p style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b">
              Hello ${escapeHtml(applicantName)},<br /><br />
              ${escapeHtml(message)}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title,
    preheader: message,
    heading: title,
    subtitle: applicantName,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Track My Application',
      url: trackingUrl,
    },
    footerNotice: "You're receiving this message from the Welcome Center recruitment team.",
  });

  const text = `Hello ${applicantName},\n\n${message}\n\nTrack your application: ${trackingUrl}\n\n---\nWelcome Hub`;

  return { subject: title, html, text };
}
