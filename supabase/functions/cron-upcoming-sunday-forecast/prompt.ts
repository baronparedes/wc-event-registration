import { sortRoleDeficitsBySeverity } from './forecast.ts';
import type { ComputedUpcomingSundayForecast, ForecastPrepBrief } from './types.ts';

export function getForecastSystemPrompt(): string {
  return `You are a ministry operations analyst for the CCF Welcome Center.
Author a concise, scannable pre-Sunday readiness brief for the Officer-in-Charge (OIC).

Guidelines:
- Focus on proactive readiness for the upcoming Sunday: expected turn-up, slot coverage, and the top staffing deficits that need walk-in outreach.
- Keep the summary crisp (2 to 3 short sentences max, single paragraph). Do NOT mechanically list every slot or role number—the OIC already sees the forecast table.
- Plain-spoken, practical, and objective.
- Use ONLY the neutral attendance-pattern terms "Regular", "Occasional", and "Infrequent" when referencing attendance frequency. NEVER use "Solid", "Moderate", or "At Risk".

Output ONLY a valid JSON object matching this schema:
{
  "summary": "2-3 concise sentences summarizing overall readiness and the primary slot/role priority.",
  "keyHighlights": [
    "3 to 4 concise action-oriented bullets (under 75 characters each)",
    "e.g. 'Expected turn-up: ~92 of 115 active volunteers (80%)'",
    "e.g. 'Top shortage: 3:00 PM Prayer Coach (needs 8 walk-ins)'",
    "e.g. '8 volunteers excused across all slots; 12 with Infrequent attendance'"
  ]
}`;
}

export function getForecastUserPrompt(forecast: ComputedUpcomingSundayForecast): string {
  const slotLines = forecast.slots
    .map(
      (s) =>
        `${s.slotLabel}: Scheduled=${s.scheduled}, Excused=${s.excused}, Active=${s.activePool}, Expected=~${Math.round(s.expectedTurnup)} (${s.expectedTurnupPct}%), Regular=${s.solidCount}, Occasional=${s.moderateCount}, Infrequent=${s.atRiskCount}`,
    )
    .join('\n');

  const deficitsBySeverity = sortRoleDeficitsBySeverity(forecast.roleDeficits);
  const deficitLines =
    deficitsBySeverity.length > 0
      ? deficitsBySeverity
          .slice(0, 8)
          .map(
            (d) =>
              `${d.slotLabel} ${d.role}: expected ~${Math.round(d.expectedTurnup)} / target ${d.target} (deficit -${d.deficit})`,
          )
          .join('\n')
      : 'None (all tracked roles meet staffing targets)';

  return `Upcoming Sunday Forecast for ${forecast.sundayDate} (${forecast.ordinalLabel}):
- Total Scheduled: ${forecast.totalScheduled}
- Total Excused: ${forecast.totalExcused}
- Active Pool: ${forecast.totalActivePool}
- Overall Expected Turn-up: ~${Math.round(forecast.totalExpected)} (${forecast.overallTurnupRate}%)

Per-Slot Breakdown:
${slotLines}

Top Role Staffing Deficits:
${deficitLines}

Generate the readiness brief JSON now.`;
}

export function buildDeterministicFallbackBrief(
  forecast: ComputedUpcomingSundayForecast,
): ForecastPrepBrief {
  const totalAtRisk = forecast.slots.reduce((sum, s) => sum + s.atRiskCount, 0);
  const topDeficit = sortRoleDeficitsBySeverity(forecast.roleDeficits)[0];

  const summary = topDeficit
    ? `Projected turn-up for ${forecast.sundayDate} (${forecast.ordinalLabel}) is ~${Math.round(forecast.totalExpected)} of ${forecast.totalActivePool} active volunteers (${forecast.overallTurnupRate}%), with ${forecast.totalExcused} excused. Primary staffing gap is ${topDeficit.slotLabel} ${topDeficit.role} (needs ${topDeficit.deficit} more). Review walk-in recommendations in Hub Calendar before Sunday.`
    : `Projected turn-up for ${forecast.sundayDate} (${forecast.ordinalLabel}) is ~${Math.round(forecast.totalExpected)} of ${forecast.totalActivePool} active volunteers (${forecast.overallTurnupRate}%), with ${forecast.totalExcused} excused. All tracked roles currently meet their projected staffing targets across slots.`;

  const keyHighlights: string[] = [
    `Expected turn-up: ~${Math.round(forecast.totalExpected)} of ${forecast.totalActivePool} active (${forecast.overallTurnupRate}%)`,
  ];

  if (topDeficit) {
    keyHighlights.push(
      `Top shortage: ${topDeficit.slotLabel} ${topDeficit.role} (needs ${topDeficit.deficit} more)`,
    );
  } else {
    keyHighlights.push('All tracked roles meet projected staffing targets');
  }

  if (forecast.totalExcused > 0 || totalAtRisk > 0) {
    keyHighlights.push(
      `${forecast.totalExcused} excused and ${totalAtRisk} Infrequent volunteers across all slots`,
    );
  }

  return {
    summary,
    keyHighlights,
    usedAi: false,
  };
}

export function parseForecastBriefResponse(
  rawText: string,
  forecast: ComputedUpcomingSundayForecast,
): ForecastPrepBrief {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim().length > 0) {
      const keyHighlights = Array.isArray(parsed.keyHighlights)
        ? parsed.keyHighlights.filter((h: unknown) => typeof h === 'string' && h.trim().length > 0)
        : [];
      const fallback = buildDeterministicFallbackBrief(forecast);
      return {
        summary: parsed.summary.trim(),
        keyHighlights: keyHighlights.length > 0 ? keyHighlights : fallback.keyHighlights,
        usedAi: true,
      };
    }
  } catch {
    // Fall through to deterministic fallback
  }

  return buildDeterministicFallbackBrief(forecast);
}
