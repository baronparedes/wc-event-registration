import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface CoachReminderSessionAiBrief {
  summary: string;
  highlights: string[];
  label: string;
}

export interface CoachReminderSessionItem {
  stepLabel: string;
  timeLabel: string;
  applicantName: string;
  role: string;
  aiBrief?: CoachReminderSessionAiBrief | null;
}

export interface RecruitmentCoachReminderEmailParams {
  coachName: string;
  sundayDate: string;
  sundayLabel: string;
  sessions: CoachReminderSessionItem[];
  actionUrl: string;
}

/**
 * Renders an HTML table of sessions assigned to a coach/reviewer,
 * including optional inline Hub AI Prep Brief blocks for interview/evaluation sessions.
 */
export function formatCoachReminderSessionsHtml(sessions: CoachReminderSessionItem[]): string {
  const rows = sessions
    .map((session) => {
      const hasBrief = Boolean(session.aiBrief && session.aiBrief.summary.trim().length > 0);
      const cellBorder = hasBrief ? 'none' : '1px solid #e4e4e7';

      const mainRow = `
      <tr>
        <td style="padding:8px 10px;border-bottom:${cellBorder};font-size:13px;color:#18181b;white-space:nowrap">${escapeHtml(session.timeLabel)}</td>
        <td style="padding:8px 10px;border-bottom:${cellBorder};font-size:13px;color:#18181b;font-weight:600">${escapeHtml(session.stepLabel)}</td>
        <td style="padding:8px 10px;border-bottom:${cellBorder};font-size:13px;color:#18181b">${escapeHtml(session.applicantName)}</td>
        <td style="padding:8px 10px;border-bottom:${cellBorder};font-size:13px;color:#52525b">${escapeHtml(session.role)}</td>
      </tr>`;

      if (!hasBrief || !session.aiBrief) {
        return mainRow;
      }

      const highlights = session.aiBrief.highlights
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .slice(0, 3);

      const bulletsHtml =
        highlights.length > 0
          ? `<ul style="margin:6px 0 0 0;padding-left:16px;font-size:12px;line-height:150%;color:#3f3f46">${highlights
              .map((item) => `<li style="margin:2px 0">${escapeHtml(item)}</li>`)
              .join('')}</ul>`
          : '';

      const briefRow = `
      <tr>
        <td colspan="4" style="padding:0 10px 10px 10px;border-bottom:1px solid #e4e4e7">
          <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:3px solid #1ca0b3;border-radius:4px;padding:8px 10px">
            <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#0e7490">${escapeHtml(session.aiBrief.label)}</p>
            <p style="margin:0;font-size:12px;line-height:150%;color:#18181b">${escapeHtml(session.aiBrief.summary)}</p>
            ${bulletsHtml}
          </div>
        </td>
      </tr>`;

      return `${mainRow}${briefRow}`;
    })
    .join('');

  return `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:6px">
      <thead>
        <tr style="background-color:#f4f4f5">
          <th align="left" style="padding:8px 10px;font-size:12px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Time</th>
          <th align="left" style="padding:8px 10px;font-size:12px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Activity</th>
          <th align="left" style="padding:8px 10px;font-size:12px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Applicant</th>
          <th align="left" style="padding:8px 10px;font-size:12px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Role</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

/**
 * Builds fallback subject, HTML, and text versions for a consolidated reminder
 * sent to an assigned recruitment coach/reviewer listing all their sessions for a Sunday.
 */
export function buildRecruitmentCoachReminderEmail(
  params: RecruitmentCoachReminderEmailParams,
): EmailTemplateOutput {
  const { coachName, sundayLabel, sessions, actionUrl } = params;
  const count = sessions.length;
  const sessionWord = count === 1 ? 'session' : 'sessions';
  const title = `Reminder: ${count} Recruitment ${count === 1 ? 'Session' : 'Sessions'} on ${sundayLabel}`;
  const preheader = `You are assigned to ${count} recruitment ${sessionWord} on ${sundayLabel}.`;
  const sessionsHtml = formatCoachReminderSessionsHtml(sessions);

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box">
      <tbody>
        <tr>
          <td style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <p style="margin:0 0 8px 0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700">
              Assigned Coaching Schedule
            </p>
            <p style="margin:0 0 14px 0;font-size:0.95em;line-height:160%;color:#18181b">
              Hello ${escapeHtml(coachName)},<br /><br />
              You have <strong>${count}</strong> scheduled recruitment ${sessionWord} assigned to you on <strong>${escapeHtml(sundayLabel)}</strong>:
            </p>
            ${sessionsHtml}
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title,
    preheader,
    heading: 'Your Upcoming Recruitment Sessions',
    subtitle: `${sundayLabel} · ${count} ${sessionWord}`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Open Welcome Hub',
      url: actionUrl,
    },
    footerNotice: "You're receiving this reminder as an assigned Welcome Center recruitment coach.",
  });

  const textLines = sessions.map(
    (s) => `- ${s.timeLabel} | ${s.stepLabel} | ${s.applicantName} (${s.role})`,
  );

  const text = [
    `Hello ${coachName},`,
    '',
    `You have ${count} scheduled recruitment ${sessionWord} on ${sundayLabel}:`,
    ...textLines,
    '',
    `Open Welcome Hub: ${actionUrl}`,
    '',
    '---',
    'Welcome Hub',
  ].join('\n');

  return { subject: title, html, text };
}
