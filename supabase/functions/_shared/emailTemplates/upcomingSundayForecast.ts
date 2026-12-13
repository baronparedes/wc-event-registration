import { escapeHtml, formatKeyHighlightsHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export type UpcomingSundayConfidenceTier = 'Solid' | 'Moderate' | 'At Risk' | 'Excused';

export interface UpcomingSundayVolunteerEntry {
  fullName: string;
  role: string;
  confidenceTier: UpcomingSundayConfidenceTier;
  isExcused: boolean;
}

export interface UpcomingSundaySlotSummary {
  slot: string;
  slotLabel: string;
  scheduled: number;
  excused: number;
  activePool: number;
  expectedTurnup: number;
  expectedTurnupPct: number;
  solidCount: number;
  moderateCount: number;
  atRiskCount: number;
  volunteers?: UpcomingSundayVolunteerEntry[];
}

export interface UpcomingSundayRoleDeficit {
  slot: string;
  slotLabel: string;
  role: string;
  target: number;
  expectedTurnup: number;
  deficit: number;
}

export interface UpcomingSundayForecastEmailParams {
  sundayDate: string;
  ordinalLabel: string;
  overallTurnupRate: number;
  totalScheduled: number;
  totalExcused: number;
  totalExpected: number;
  slots: UpcomingSundaySlotSummary[];
  roleDeficits: UpcomingSundayRoleDeficit[];
  summary: string;
  keyHighlights: string[];
  actionUrl: string;
}

export function formatUpcomingSlotBreakdownHtml(slots: UpcomingSundaySlotSummary[]): string {
  if (slots.length === 0) {
    return '<p style="margin:0;padding:0;font-size:0.95em;color:#52525b;">No scheduled service slots found.</p>';
  }

  const rows = slots
    .map(
      (slot) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e4e4e7;font-size:0.9em;font-weight:700;color:#0f172a;white-space:nowrap;">${escapeHtml(slot.slotLabel)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e4e4e7;font-size:0.9em;color:#18181b;text-align:center;">${slot.scheduled} <span style="color:#71717a;font-size:0.85em;">(${slot.excused} exc)</span></td>
        <td style="padding:10px 8px;border-bottom:1px solid #e4e4e7;font-size:0.9em;font-weight:700;color:#0f172a;text-align:center;">~${Math.round(slot.expectedTurnup)} <span style="color:#0d9488;">(${slot.expectedTurnupPct}%)</span></td>
        <td style="padding:10px 8px;border-bottom:1px solid #e4e4e7;font-size:0.85em;color:#52525b;text-align:right;white-space:nowrap;">S:${slot.solidCount} / M:${slot.moderateCount} / R:${slot.atRiskCount}</td>
      </tr>
    `,
    )
    .join('');

  return `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;">
      <thead>
        <tr>
          <th style="padding:8px;border-bottom:2px solid #d4d4d8;font-size:0.75em;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;text-align:left;">Slot</th>
          <th style="padding:8px;border-bottom:2px solid #d4d4d8;font-size:0.75em;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;text-align:center;">Scheduled</th>
          <th style="padding:8px;border-bottom:2px solid #d4d4d8;font-size:0.75em;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;text-align:center;">Expected</th>
          <th style="padding:8px;border-bottom:2px solid #d4d4d8;font-size:0.75em;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;text-align:right;">Tiers</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="margin:8px 0 0 0;padding:0;font-size:0.8em;color:#71717a;">Tiers: S = Solid, M = Moderate, R = At Risk</p>
  `;
}

export function formatUpcomingDeficitSummaryHtml(deficits: UpcomingSundayRoleDeficit[]): string {
  const activeDeficits = deficits.filter((d) => d.deficit > 0);
  if (activeDeficits.length === 0) {
    return '<p style="margin:0;padding:0;font-size:0.95em;color:#059669;font-weight:600;">All tracked roles meet their projected staffing targets across all slots.</p>';
  }

  const items = activeDeficits
    .map(
      (d) =>
        `<li style="margin:0 0 6px 0;"><strong>${escapeHtml(d.slotLabel)} &middot; ${escapeHtml(d.role)}:</strong> needs <strong>${d.deficit}</strong> more (expected ~${Math.round(d.expectedTurnup)} / target ${d.target})</li>`,
    )
    .join('');

  return `<ul style="margin:0;padding-left:20px;line-height:160%;font-size:0.95em;color:#18181b;">${items}</ul>`;
}

function getTierBadgeStyle(tier: UpcomingSundayConfidenceTier): string {
  switch (tier) {
    case 'Solid':
      return 'background-color:#d1fae5;color:#065f46;';
    case 'Moderate':
      return 'background-color:#fef3c7;color:#92400e;';
    case 'At Risk':
      return 'background-color:#ffe4e6;color:#9f1239;';
    case 'Excused':
      return 'background-color:#e4e4e7;color:#52525b;';
  }
}

export function formatUpcomingVolunteerRosterHtml(slots: UpcomingSundaySlotSummary[]): string {
  const slotsWithVolunteers = slots.filter((s) => (s.volunteers?.length ?? 0) > 0);
  if (slotsWithVolunteers.length === 0) {
    return '<p style="margin:0;padding:0;font-size:0.95em;color:#52525b;">No scheduled volunteers for this Sunday.</p>';
  }

  return slotsWithVolunteers
    .map((slot) => {
      const volunteers = slot.volunteers ?? [];
      const byRole = new Map<string, UpcomingSundayVolunteerEntry[]>();
      for (const v of volunteers) {
        const list = byRole.get(v.role) ?? [];
        list.push(v);
        byRole.set(v.role, list);
      }

      const roleBlocks = Array.from(byRole.entries())
        .map(([role, members]) => {
          const rows = members
            .map((m) => {
              const nameStyle = m.isExcused
                ? 'color:#71717a;text-decoration:line-through;'
                : 'color:#18181b;';
              const badgeStyle = getTierBadgeStyle(m.confidenceTier);
              return `
                <tr>
                  <td style="padding:4px 0;font-size:0.9em;${nameStyle}">${escapeHtml(m.fullName)}</td>
                  <td style="padding:4px 0;text-align:right;white-space:nowrap;">
                    <span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:0.75em;font-weight:600;${badgeStyle}">${escapeHtml(m.confidenceTier)}</span>
                  </td>
                </tr>
              `;
            })
            .join('');

          return `
            <div style="margin:10px 0 0 0;">
              <div style="font-size:0.8em;font-weight:700;color:#52525b;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">${escapeHtml(role)} (${members.length})</div>
              <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;">
                <tbody>${rows}</tbody>
              </table>
            </div>
          `;
        })
        .join('');

      return `
        <div style="margin:0 0 16px 0;padding-bottom:12px;border-bottom:1px solid #e4e4e7;">
          <div style="font-size:0.95em;font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(slot.slotLabel)} <span style="font-weight:500;color:#71717a;font-size:0.85em;">(${slot.scheduled} scheduled, ${slot.excused} excused)</span></div>
          ${roleBlocks}
        </div>
      `;
    })
    .join('');
}

export function buildUpcomingSundayForecastEmail(
  params: UpcomingSundayForecastEmailParams,
): EmailTemplateOutput {
  const {
    sundayDate,
    ordinalLabel,
    overallTurnupRate,
    totalScheduled,
    totalExcused,
    totalExpected,
    slots,
    roleDeficits,
    summary,
    keyHighlights,
    actionUrl,
  } = params;

  const subject = `Upcoming Sunday Schedule & Forecast (${sundayDate})`;
  const slotBreakdownHtml = formatUpcomingSlotBreakdownHtml(slots);
  const deficitSummaryHtml = formatUpcomingDeficitSummaryHtml(roleDeficits);
  const keyHighlightsHtml = formatKeyHighlightsHtml(keyHighlights);
  const volunteerRosterHtml = formatUpcomingVolunteerRosterHtml(slots);

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:14px;background-color:#f4f4f5;border-radius:6px;width:33%;text-align:center;">
            <div style="font-size:0.75em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Expected Turn-up</div>
            <div style="font-size:1.4em;font-weight:700;color:#0f172a;margin-top:4px;">~${Math.round(totalExpected)} (${overallTurnupRate}%)</div>
          </td>
          <td style="width:10px;"></td>
          <td style="padding:14px;background-color:#f4f4f5;border-radius:6px;width:33%;text-align:center;">
            <div style="font-size:0.75em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Scheduled</div>
            <div style="font-size:1.4em;font-weight:700;color:#0f172a;margin-top:4px;">${totalScheduled}</div>
          </td>
          <td style="width:10px;"></td>
          <td style="padding:14px;background-color:#f4f4f5;border-radius:6px;width:33%;text-align:center;">
            <div style="font-size:0.75em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Excused</div>
            <div style="font-size:1.4em;font-weight:700;color:#0f172a;margin-top:4px;">${totalExcused}</div>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:16px 20px;background-color:#f4f4f5;border-radius:6px;">
            <div style="font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px;">Prep Summary</div>
            <p style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b;">${escapeHtml(summary)}</p>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:16px 20px;background-color:#f4f4f5;border-radius:6px;">
            <div style="font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px;">Per-Slot Forecast</div>
            ${slotBreakdownHtml}
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:16px 20px;background-color:#f4f4f5;border-radius:6px;">
            <div style="font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px;">Staffing Watchlist</div>
            ${deficitSummaryHtml}
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:16px 20px;background-color:#f4f4f5;border-radius:6px;">
            <div style="font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px;">Key Prep Highlights</div>
            <ul style="margin:0;padding-left:20px;line-height:160%;font-size:0.95em;color:#18181b;">${keyHighlightsHtml}</ul>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin:0 0 12px 0;padding:0 24px;box-sizing:border-box;">
      <tbody>
        <tr>
          <td style="padding:16px 20px;background-color:#f4f4f5;border-radius:6px;">
            <div style="font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px;">Scheduled Volunteers</div>
            ${volunteerRosterHtml}
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title: subject,
    preheader: `Upcoming Sunday (${sundayDate}): ~${Math.round(totalExpected)} expected (${overallTurnupRate}%), ${totalScheduled} scheduled, ${totalExcused} excused.`,
    heading: 'Upcoming Sunday Forecast',
    subtitle: `${sundayDate} · ${ordinalLabel}`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Open Hub Calendar',
      url: actionUrl,
    },
    footerNotice:
      "You're receiving this message because your role is subscribed to upcoming Sunday schedule and forecast briefings.",
  });

  const slotLines = slots.map(
    (s) =>
      `- ${s.slotLabel}: ${s.scheduled} scheduled (${s.excused} excused) | Expected ~${Math.round(s.expectedTurnup)} (${s.expectedTurnupPct}%) | Solid ${s.solidCount}, Moderate ${s.moderateCount}, At Risk ${s.atRiskCount}`,
  );
  const activeDeficits = roleDeficits.filter((d) => d.deficit > 0);
  const deficitLines =
    activeDeficits.length > 0
      ? activeDeficits.map(
          (d) =>
            `- ${d.slotLabel} ${d.role}: needs ${d.deficit} more (expected ~${Math.round(d.expectedTurnup)} / target ${d.target})`,
        )
      : ['- All tracked roles meet projected staffing targets.'];
  const highlightLines = keyHighlights.map((h) => `- ${h}`);
  const rosterLines: string[] = [];
  for (const s of slots) {
    const volunteers = s.volunteers ?? [];
    if (volunteers.length === 0) continue;
    rosterLines.push(`${s.slotLabel} (${s.scheduled} scheduled, ${s.excused} excused):`);
    for (const v of volunteers) {
      rosterLines.push(`  - [${v.role}] ${v.fullName} (${v.confidenceTier})`);
    }
  }

  const text = [
    `Upcoming Sunday Schedule & Forecast (${sundayDate} · ${ordinalLabel})`,
    '',
    `Expected Turn-up: ~${Math.round(totalExpected)} (${overallTurnupRate}%)`,
    `Scheduled: ${totalScheduled} | Excused: ${totalExcused}`,
    '',
    'Prep Summary:',
    summary,
    '',
    'Per-Slot Forecast:',
    ...slotLines,
    '',
    'Staffing Watchlist:',
    ...deficitLines,
    '',
    'Key Prep Highlights:',
    ...highlightLines,
    ...(rosterLines.length > 0 ? ['', 'Scheduled Volunteers:', ...rosterLines] : []),
    '',
    `Open Hub Calendar: ${actionUrl}`,
    '',
    '---',
    'Welcome Hub',
  ].join('\n');

  return { subject, html, text };
}
