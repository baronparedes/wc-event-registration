import { escapeHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export interface RecruitmentDigestSessionItem {
  stepNumber: number;
  stepLabel: string;
  timeLabel: string;
  applicantName: string;
  role: string;
  coachName: string | null;
}

export interface RecruitmentStepCountItem {
  stepLabel: string;
  count: number;
}

export interface RecruitmentUpcomingDigestEmailParams {
  sundayDate: string;
  sundayLabel: string;
  sessions: RecruitmentDigestSessionItem[];
  stepCounts: RecruitmentStepCountItem[];
  unassignedCount: number;
  actionUrl: string;
}

/**
 * Renders HTML step summary pills/list for the admin digest.
 */
export function formatRecruitmentStepSummaryHtml(stepCounts: RecruitmentStepCountItem[]): string {
  const items = stepCounts
    .map(
      (item) =>
        `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:999px;font-size:12px;color:#18181b;font-weight:600">${escapeHtml(item.stepLabel)}: ${item.count}</span>`,
    )
    .join('');

  return `<div style="margin:0;padding:0">${items}</div>`;
}

/**
 * Renders an optional amber warning banner when sessions have no assigned coach.
 */
export function formatRecruitmentUnassignedNoticeHtml(unassignedCount: number): string {
  if (unassignedCount <= 0) {
    return '';
  }

  const label =
    unassignedCount === 1
      ? '1 session currently has'
      : `${unassignedCount} sessions currently have`;
  return `
    <div style="margin:12px 0 0 0;padding:10px 14px;background-color:#fef3c7;border:1px solid #fcd34d;border-radius:6px;font-size:13px;color:#92400e">
      <strong>Action needed:</strong> ${escapeHtml(label)} no assigned coach yet. Please assign a reviewer before Sunday service.
    </div>
  `;
}

/**
 * Groups sessions by step number (Steps 2-6) in pipeline order, preserving chronological order within each group.
 */
function groupSessionsByStep(
  sessions: RecruitmentDigestSessionItem[],
): Array<{ stepNumber: number; stepLabel: string; items: RecruitmentDigestSessionItem[] }> {
  const byStep = new Map<
    number,
    { stepNumber: number; stepLabel: string; items: RecruitmentDigestSessionItem[] }
  >();

  for (const session of sessions) {
    const existing = byStep.get(session.stepNumber);
    if (existing) {
      existing.items.push(session);
    } else {
      byStep.set(session.stepNumber, {
        stepNumber: session.stepNumber,
        stepLabel: session.stepLabel,
        items: [session],
      });
    }
  }

  return Array.from(byStep.values()).sort((a, b) => a.stepNumber - b.stepNumber);
}

/**
 * Renders activity-segregated schedule tables (one section per recruitment step) for the admin digest.
 */
export function formatRecruitmentDigestTableHtml(sessions: RecruitmentDigestSessionItem[]): string {
  const groups = groupSessionsByStep(sessions);

  return groups
    .map((group, groupIndex) => {
      const countLabel = `${group.items.length} ${group.items.length === 1 ? 'session' : 'sessions'}`;
      const marginTop = groupIndex === 0 ? '0' : '14px';

      const rows = group.items
        .map((session, rowIndex) => {
          const borderBottom = rowIndex === group.items.length - 1 ? 'none' : '1px solid #e4e4e7';
          const coachCell = session.coachName
            ? escapeHtml(session.coachName)
            : '<span style="color:#b45309;font-weight:600">Unassigned</span>';

          return `
      <tr>
        <td style="padding:8px 10px;border-bottom:${borderBottom};font-size:13px;color:#18181b;white-space:nowrap">${escapeHtml(session.timeLabel)}</td>
        <td style="padding:8px 10px;border-bottom:${borderBottom};font-size:13px;color:#18181b;font-weight:600">${escapeHtml(session.applicantName)}</td>
        <td style="padding:8px 10px;border-bottom:${borderBottom};font-size:13px;color:#52525b">${escapeHtml(session.role)}</td>
        <td style="padding:8px 10px;border-bottom:${borderBottom};font-size:13px;color:#18181b">${coachCell}</td>
      </tr>`;
        })
        .join('');

      return `
    <div style="margin:${marginTop} 0 0 0;border:1px solid #e4e4e7;border-radius:6px;overflow:hidden;background-color:#ffffff">
      <div style="padding:10px 12px;background-color:#f8fafc;border-bottom:1px solid #e4e4e7">
        <span style="font-size:13px;font-weight:700;color:#0f172a">${escapeHtml(group.stepLabel)}</span>
        <span style="margin-left:8px;display:inline-block;padding:2px 8px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:999px;font-size:11px;font-weight:600;color:#52525b">${escapeHtml(countLabel)}</span>
      </div>
      <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;background-color:#ffffff">
        <thead>
          <tr style="background-color:#f4f4f5">
            <th align="left" style="padding:7px 10px;font-size:11px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Time</th>
            <th align="left" style="padding:7px 10px;font-size:11px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Applicant</th>
            <th align="left" style="padding:7px 10px;font-size:11px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Role</th>
            <th align="left" style="padding:7px 10px;font-size:11px;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #e4e4e7">Coach</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>`;
    })
    .join('');
}

/**
 * Builds fallback subject, HTML, and text versions for the admin/staff
 * upcoming Sunday recruitment activities digest.
 */
export function buildRecruitmentUpcomingDigestEmail(
  params: RecruitmentUpcomingDigestEmailParams,
): EmailTemplateOutput {
  const { sundayLabel, sessions, stepCounts, unassignedCount, actionUrl } = params;
  const total = sessions.length;
  const sessionWord = total === 1 ? 'session' : 'sessions';
  const title = `Upcoming Recruitment Activities (${sundayLabel})`;
  const preheader = `${total} scheduled recruitment ${sessionWord} for ${sundayLabel}${unassignedCount > 0 ? ` (${unassignedCount} unassigned)` : ''}.`;

  const stepSummaryHtml = formatRecruitmentStepSummaryHtml(stepCounts);
  const unassignedNoticeHtml = formatRecruitmentUnassignedNoticeHtml(unassignedCount);
  const tableHtml = formatRecruitmentDigestTableHtml(sessions);

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box">
      <tbody>
        <tr>
          <td style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <p style="margin:0 0 8px 0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700">
              Schedule Overview
            </p>
            <p style="margin:0 0 10px 0;font-size:0.95em;line-height:160%;color:#18181b">
              There ${total === 1 ? 'is' : 'are'} <strong>${total}</strong> scheduled recruitment ${sessionWord} for <strong>${escapeHtml(sundayLabel)}</strong>.
            </p>
            ${stepSummaryHtml}
            ${unassignedNoticeHtml}
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box">
      <tbody>
        <tr>
          <td style="margin:0;padding:0">
            ${tableHtml}
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title,
    preheader,
    heading: 'Upcoming Recruitment Activities',
    subtitle: `${sundayLabel} · ${total} ${sessionWord}`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Open Hub Calendar',
      url: actionUrl,
    },
    footerNotice:
      "You're receiving this digest based on your Welcome Hub recruitment notification role.",
  });

  const summaryText = stepCounts.map((s) => `${s.stepLabel}: ${s.count}`).join(', ');
  const groupedSectionsText = groupSessionsByStep(sessions).flatMap((group) => [
    `${group.stepLabel} (${group.items.length}):`,
    ...group.items.map(
      (s) =>
        `  - ${s.timeLabel} | ${s.applicantName} (${s.role}) | Coach: ${s.coachName ?? 'Unassigned'}`,
    ),
    '',
  ]);

  const text = [
    `Upcoming Recruitment Activities — ${sundayLabel}`,
    `Total: ${total} ${sessionWord} (${summaryText})`,
    ...(unassignedCount > 0
      ? [`Action needed: ${unassignedCount} session(s) have no assigned coach yet.`]
      : []),
    '',
    ...groupedSectionsText,
    `Open Hub Calendar: ${actionUrl}`,
    '',
    '---',
    'Welcome Hub',
  ].join('\n');

  return { subject: title, html, text };
}
