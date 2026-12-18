import { escapeHtml, formatKeyHighlightsHtml } from '../emailTemplate.ts';
import type { EmailTemplateOutput } from './approvalReview.ts';
import { renderBaseEmailLayout } from './base.ts';

export type UpcomingSundayConfidenceTier = 'Regular' | 'Occasional' | 'Infrequent' | 'Excused';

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

const DEFAULT_SLOT_ORDER: Record<string, number> = {
  '9AM': 0,
  '12NN': 1,
  '3PM': 2,
};

interface DeficitSlotGroup {
  slot: string;
  slotLabel: string;
  items: UpcomingSundayRoleDeficit[];
  totalDeficit: number;
}

function groupDeficitsBySlot(
  deficits: readonly UpcomingSundayRoleDeficit[],
  slots?: readonly Pick<UpcomingSundaySlotSummary, 'slot'>[],
): DeficitSlotGroup[] {
  const activeDeficits = deficits.filter((d) => d.deficit > 0);
  if (activeDeficits.length === 0) {
    return [];
  }

  const slotOrderMap = new Map<string, number>();
  if (slots && slots.length > 0) {
    slots.forEach((s, idx) => {
      if (!slotOrderMap.has(s.slot)) {
        slotOrderMap.set(s.slot, idx);
      }
    });
  }

  const groupsBySlot = new Map<string, DeficitSlotGroup>();
  for (const deficit of activeDeficits) {
    const existing = groupsBySlot.get(deficit.slot);
    if (existing) {
      existing.items.push(deficit);
      existing.totalDeficit += deficit.deficit;
    } else {
      groupsBySlot.set(deficit.slot, {
        slot: deficit.slot,
        slotLabel: deficit.slotLabel,
        items: [deficit],
        totalDeficit: deficit.deficit,
      });
    }
  }

  const insertionIndex = new Map<string, number>();
  let idx = 0;
  for (const key of groupsBySlot.keys()) {
    insertionIndex.set(key, idx++);
  }

  return Array.from(groupsBySlot.values()).sort((a, b) => {
    const orderA =
      slotOrderMap.get(a.slot) ?? DEFAULT_SLOT_ORDER[a.slot] ?? Number.MAX_SAFE_INTEGER;
    const orderB =
      slotOrderMap.get(b.slot) ?? DEFAULT_SLOT_ORDER[b.slot] ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return (insertionIndex.get(a.slot) ?? 0) - (insertionIndex.get(b.slot) ?? 0);
  });
}

const TIER_DOT_COLORS: Record<Exclude<UpcomingSundayConfidenceTier, 'Excused'>, string> = {
  Regular: '#10b981',
  Occasional: '#f59e0b',
  Infrequent: '#f43f5e',
};

function renderTierDotHtml(
  tier: Exclude<UpcomingSundayConfidenceTier, 'Excused'>,
  sizePx = 8,
): string {
  const color = TIER_DOT_COLORS[tier];
  const label = escapeHtml(tier);
  return `<span title="${label}" aria-label="${label}" style="display:inline-block;width:${sizePx}px;height:${sizePx}px;border-radius:9999px;background-color:${color};vertical-align:middle;"></span>`;
}

function renderTierColorLegendHtml(marginStyle = 'margin:10px 0 0 0;'): string {
  return `<p style="${marginStyle}padding:0;font-size:12px;color:#64748b;">Legend: ${renderTierDotHtml('Regular')} <span style="vertical-align:middle;">Regular</span> &nbsp;&middot;&nbsp; ${renderTierDotHtml('Occasional')} <span style="vertical-align:middle;">Occasional</span> &nbsp;&middot;&nbsp; ${renderTierDotHtml('Infrequent')} <span style="vertical-align:middle;">Infrequent</span></p>`;
}

export function formatUpcomingSlotBreakdownHtml(slots: UpcomingSundaySlotSummary[]): string {
  if (slots.length === 0) {
    return '<p style="margin:0;padding:0;font-size:14px;color:#64748b;">No scheduled service slots found.</p>';
  }

  const rows = slots
    .map((slot, index) => {
      const borderStyle = index < slots.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : '';
      return `
      <tr>
        <td style="padding:10px 8px 10px 0;${borderStyle}font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap;">${escapeHtml(slot.slotLabel)}</td>
        <td style="padding:10px 8px;${borderStyle}font-size:13px;color:#18181b;text-align:center;white-space:nowrap;">${slot.scheduled} <span style="color:#64748b;font-size:12px;">(${slot.excused} exc)</span></td>
        <td style="padding:10px 8px;${borderStyle}font-size:13px;font-weight:700;color:#0f172a;text-align:center;white-space:nowrap;">~${Math.round(slot.expectedTurnup)} <span style="color:#0d9488;">(${slot.expectedTurnupPct}%)</span></td>
        <td style="padding:10px 0 10px 8px;${borderStyle}font-size:12px;color:#52525b;text-align:right;white-space:nowrap;">${renderTierDotHtml('Regular')} <span style="vertical-align:middle;">${slot.solidCount}</span> &nbsp;&middot;&nbsp; ${renderTierDotHtml('Occasional')} <span style="vertical-align:middle;">${slot.moderateCount}</span> &nbsp;&middot;&nbsp; ${renderTierDotHtml('Infrequent')} <span style="vertical-align:middle;">${slot.atRiskCount}</span></td>
      </tr>
    `;
    })
    .join('');

  return `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;">
      <thead>
        <tr>
          <th style="padding:0 8px 8px 0;border-bottom:1px solid #cbd5e1;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;text-align:left;font-weight:700;">Slot</th>
          <th style="padding:0 8px 8px 8px;border-bottom:1px solid #cbd5e1;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;text-align:center;font-weight:700;">Scheduled</th>
          <th style="padding:0 8px 8px 8px;border-bottom:1px solid #cbd5e1;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;text-align:center;font-weight:700;">Expected</th>
          <th style="padding:0 0 8px 8px;border-bottom:1px solid #cbd5e1;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;text-align:right;font-weight:700;">Breakdown</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${renderTierColorLegendHtml()}
  `;
}

export function formatUpcomingDeficitSummaryHtml(
  deficits: UpcomingSundayRoleDeficit[],
  slots?: readonly Pick<UpcomingSundaySlotSummary, 'slot'>[],
): string {
  const slotGroups = groupDeficitsBySlot(deficits, slots);
  if (slotGroups.length === 0) {
    return '<div style="padding:12px 14px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid #10b981;border-radius:6px;font-size:14px;line-height:1.5;color:#065f46;font-weight:600;">&#10003; All tracked roles meet their projected staffing targets across all slots.</div>';
  }

  const slotCards = slotGroups
    .map((group, groupIndex) => {
      const roleCountLabel = group.items.length === 1 ? '1 role' : `${group.items.length} roles`;
      const cardMargin = groupIndex < slotGroups.length - 1 ? 'margin:0 0 12px 0;' : 'margin:0;';
      const rows = group.items
        .map((d, rowIndex) => {
          const borderStyle =
            rowIndex < group.items.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : '';
          return `
            <tr>
              <td style="padding:8px 8px 8px 0;${borderStyle}font-size:13px;font-weight:600;color:#0f172a;">${escapeHtml(d.role)}</td>
              <td style="padding:8px 8px;${borderStyle}font-size:13px;color:#3f3f46;text-align:center;white-space:nowrap;">~${Math.round(d.expectedTurnup)} <span style="color:#94a3b8;">/</span> ${d.target}</td>
              <td style="padding:8px 0 8px 8px;${borderStyle}text-align:right;white-space:nowrap;">
                <span style="display:inline-block;padding:2px 9px;border-radius:9999px;font-size:12px;font-weight:700;background-color:#ffe4e6;color:#9f1239;white-space:nowrap;">Needs ${d.deficit}</span>
              </td>
            </tr>
          `;
        })
        .join('');

      return `
        <div style="${cardMargin}background-color:#ffffff;border:1px solid #fde68a;border-radius:6px;padding:10px 12px;">
          <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;margin-bottom:6px;">
            <tbody>
              <tr>
                <td style="font-size:14px;font-weight:700;color:#0f172a;padding:0;">${escapeHtml(group.slotLabel)}</td>
                <td style="font-size:12px;font-weight:600;color:#92400e;text-align:right;white-space:nowrap;padding:0;">${roleCountLabel} &middot; ${group.totalDeficit} needed</td>
              </tr>
            </tbody>
          </table>
          <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;">
            <thead>
              <tr>
                <th style="padding:4px 8px 6px 0;border-bottom:1px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;text-align:left;font-weight:700;">Role</th>
                <th style="padding:4px 8px 6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;text-align:center;font-weight:700;white-space:nowrap;">Exp / Target</th>
                <th style="padding:4px 0 6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;text-align:right;font-weight:700;white-space:nowrap;">Gap</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    })
    .join('');

  return `<div style="padding:12px;background-color:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;border-radius:6px;">${slotCards}</div>`;
}

function renderVolunteerTierIndicatorHtml(tier: UpcomingSundayConfidenceTier): string {
  if (tier === 'Excused') {
    return '<span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;background-color:#e4e4e7;color:#52525b;">Excused</span>';
  }
  return renderTierDotHtml(tier, 10);
}

export function formatUpcomingVolunteerRosterHtml(slots: UpcomingSundaySlotSummary[]): string {
  const slotsWithVolunteers = slots.filter((s) => (s.volunteers?.length ?? 0) > 0);
  if (slotsWithVolunteers.length === 0) {
    return '<p style="margin:0;padding:0;font-size:14px;color:#64748b;">No scheduled volunteers for this Sunday.</p>';
  }

  const slotHtml = slotsWithVolunteers
    .map((slot, slotIndex) => {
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
            .map((m, memberIndex) => {
              const nameStyle = m.isExcused
                ? 'color:#71717a;text-decoration:line-through;'
                : 'color:#18181b;';
              const indicatorHtml = renderVolunteerTierIndicatorHtml(m.confidenceTier);
              const rowBorder =
                memberIndex < members.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : '';
              return `
                <tr>
                  <td style="padding:5px 8px 5px 0;${rowBorder}font-size:13px;${nameStyle}">${escapeHtml(m.fullName)}</td>
                  <td style="padding:5px 0;${rowBorder}text-align:right;white-space:nowrap;">
                    ${indicatorHtml}
                  </td>
                </tr>
              `;
            })
            .join('');

          return `
            <div style="margin:10px 0 0 0;padding:0 2px;">
              <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">${escapeHtml(role)} (${members.length})</div>
              <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;">
                <tbody>${rows}</tbody>
              </table>
            </div>
          `;
        })
        .join('');

      const slotSpacing =
        slotIndex < slotsWithVolunteers.length - 1 ? 'margin:0 0 16px 0;' : 'margin:0;';
      return `
        <div style="${slotSpacing}">
          <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="border-collapse:collapse;width:100%;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
            <tbody>
              <tr>
                <td style="padding:7px 10px;font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(slot.slotLabel)}</td>
                <td style="padding:7px 10px;font-size:12px;font-weight:500;color:#64748b;text-align:right;white-space:nowrap;">${slot.scheduled} scheduled &middot; ${slot.excused} excused</td>
              </tr>
            </tbody>
          </table>
          ${roleBlocks}
        </div>
      `;
    })
    .join('');

  return `${renderTierColorLegendHtml('margin:0 0 12px 0;')}${slotHtml}`;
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
  const deficitSummaryHtml = formatUpcomingDeficitSummaryHtml(roleDeficits, slots);
  const keyHighlightsHtml = formatKeyHighlightsHtml(keyHighlights);
  const volunteerRosterHtml = formatUpcomingVolunteerRosterHtml(slots);

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="width:100%;border-collapse:collapse;">
      <tbody>
        <tr>
          <td style="padding:12px 24px 14px 24px;">
            <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="width:100%;border-collapse:collapse;">
              <tbody>
                <tr>
                  <td class="stat-cell" style="padding:14px 12px;background-color:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;width:32%;text-align:center;">
                    <div style="font-size:11px;color:#0f766e;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Expected Turn-up</div>
                    <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:4px;">~${Math.round(totalExpected)} <span style="color:#0d9488;font-size:15px;">(${overallTurnupRate}%)</span></div>
                  </td>
                  <td class="stat-spacer" style="width:2%;"></td>
                  <td class="stat-cell" style="padding:14px 12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:32%;text-align:center;">
                    <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Scheduled</div>
                    <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:4px;">${totalScheduled}</div>
                  </td>
                  <td class="stat-spacer" style="width:2%;"></td>
                  <td class="stat-cell" style="padding:14px 12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:32%;text-align:center;">
                    <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;">Excused</div>
                    <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:4px;">${totalExcused}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:0 24px 14px 24px;">
            <div style="padding:16px 18px;background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #1ca0b3;border-radius:6px;">
              <div style="font-size:11px;color:#0f766e;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:8px;">Prep Summary</div>
              <p style="margin:0;padding:0;font-size:14px;line-height:1.6;color:#18181b;">${escapeHtml(summary)}</p>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:0 24px 14px 24px;">
            <div style="padding:16px 18px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:10px;">Per-Slot Forecast</div>
              ${slotBreakdownHtml}
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:0 24px 14px 24px;">
            <div style="padding:16px 18px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#92400e;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:10px;">Staffing Watchlist</div>
              ${deficitSummaryHtml}
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:0 24px 14px 24px;">
            <div style="padding:16px 18px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:8px;">Key Prep Highlights</div>
              <div style="font-size:14px;line-height:1.6;color:#18181b;">${keyHighlightsHtml}</div>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:0 24px 14px 24px;">
            <div style="padding:16px 18px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:10px;">Scheduled Volunteers</div>
              ${volunteerRosterHtml}
            </div>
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
      `- ${s.slotLabel}: ${s.scheduled} scheduled (${s.excused} excused) | Expected ~${Math.round(s.expectedTurnup)} (${s.expectedTurnupPct}%) | Regular ${s.solidCount}, Occasional ${s.moderateCount}, Infrequent ${s.atRiskCount}`,
  );
  const deficitGroups = groupDeficitsBySlot(roleDeficits, slots);
  const deficitLines: string[] = [];
  if (deficitGroups.length > 0) {
    for (const group of deficitGroups) {
      deficitLines.push(`${group.slotLabel}:`);
      for (const d of group.items) {
        deficitLines.push(
          `  - ${d.role}: needs ${d.deficit} more (expected ~${Math.round(d.expectedTurnup)} / target ${d.target})`,
        );
      }
    }
  } else {
    deficitLines.push('- All tracked roles meet projected staffing targets.');
  }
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
