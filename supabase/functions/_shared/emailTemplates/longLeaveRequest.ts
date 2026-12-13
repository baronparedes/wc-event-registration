import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface LongLeaveNotificationEmailParams {
  requesterName: string;
  memberId: string;
  startDate: string;
  endDate: string;
  services: string[];
  reason?: string | null;
  approvalsUrl: string;
}

/**
 * Builds fallback subject, HTML, and text versions for a Long Leave submission alert
 * sent to configured reviewer roles (used when no custom Resend template ID is configured).
 */
export function buildLongLeaveNotificationEmail(
  params: LongLeaveNotificationEmailParams,
): EmailTemplateOutput {
  const { requesterName, memberId, startDate, endDate, services, reason, approvalsUrl } = params;

  const subject = `Long Leave Request - ${requesterName}`;
  const heading = 'New Long Leave Request';
  const description = 'A volunteer has submitted a long leave request that is now pending review:';

  const details: Array<{ label: string; value: string }> = [
    { label: 'Volunteer', value: `${requesterName} (${memberId})` },
    { label: 'Duration', value: `${startDate} to ${endDate}` },
    { label: 'Services', value: services.join(', ') },
  ];
  if (reason?.trim()) {
    details.push({ label: 'Reason', value: reason.trim() });
  }

  const detailsHtml = details
    .map(
      (item) => `
      <div style="margin: 0 0 8px 0; font-size: 0.95em;">
        <span style="color: #71717a; font-weight: 600;">${escapeHtml(item.label)}:</span>
        <strong style="color: #0f172a; margin-left: 6px;">${escapeHtml(item.value)}</strong>
      </div>
    `,
    )
    .join('');

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Leave Notice</p>
            </div>
            <p style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b">${escapeHtml(description)}</p>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Request Details</p>
            </div>
            <div style="margin:0;padding:0;line-height:160%;">
              ${detailsHtml}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title: subject,
    preheader: `${requesterName} requested long leave (${startDate} to ${endDate})`,
    heading,
    subtitle: `${requesterName} (${memberId})`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Review in Approvals',
      url: approvalsUrl,
    },
    footerNotice:
      "You're receiving this message because your role is subscribed to long leave alerts.",
  });

  const detailsText = details.map((d) => `${d.label}: ${d.value}`).join('\n');
  const text = `${heading}\n\n${description}\n\n${detailsText}\n\nReview in Approvals: ${approvalsUrl}\n\n---\nWelcome Hub`;

  return { subject, html, text };
}
