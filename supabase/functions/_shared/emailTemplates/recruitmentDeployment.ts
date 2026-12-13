import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface RecruitmentDeploymentEmailParams {
  applicantName: string;
  role: string;
  memberId: string;
  profileUrl: string;
}

/**
 * Builds fallback subject, HTML, and text versions for the volunteer deployment welcome email
 * (used when no custom Resend template ID is configured).
 */
export function buildRecruitmentDeploymentEmail(
  params: RecruitmentDeploymentEmailParams,
): EmailTemplateOutput {
  const { applicantName, role, memberId, profileUrl } = params;
  const subject = 'Welcome to the Welcome Center team';
  const message = `You have been deployed as a ${role}. Your member ID is ${memberId}.`;

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Deployment Confirmed</p>
            </div>
            <p style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b">
              Welcome, ${escapeHtml(applicantName)}!<br /><br />
              ${escapeHtml(message)}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Volunteer Details</p>
            </div>
            <div style="margin:0 0 8px 0; font-size: 0.95em;">
              <span style="color: #71717a; font-weight: 600;">Role:</span>
              <strong style="color: #0f172a; margin-left: 6px;">${escapeHtml(role)}</strong>
            </div>
            <div style="margin:0; font-size: 0.95em;">
              <span style="color: #71717a; font-weight: 600;">Member ID:</span>
              <strong style="color: #0f172a; margin-left: 6px;">${escapeHtml(memberId)}</strong>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title: subject,
    preheader: message,
    heading: 'Welcome to the Team!',
    subtitle: `${applicantName} · ${role}`,
    headingColor: '#059669',
    bodyHtml,
    ctaButton: {
      label: 'View My Profile',
      url: profileUrl,
    },
    footerNotice: "You're receiving this message from the Welcome Center team.",
  });

  const text = `Welcome, ${applicantName}. ${message}\n\nView your profile: ${profileUrl}\n\n---\nWelcome Hub`;

  return { subject, html, text };
}
