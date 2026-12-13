import type {
  UpcomingSundayRoleDeficit,
  UpcomingSundaySlotSummary,
} from '@/shared/emailTemplates/upcomingSundayForecast.ts';
import { z } from '@/shared/validation.ts';

export type TimeSlot = '9AM' | '12NN' | '3PM';

export type SundayKey =
  | 'first_sunday'
  | 'second_sunday'
  | 'third_sunday'
  | 'fourth_sunday'
  | 'fifth_sunday';

export function isSundayDateString(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d &&
    date.getUTCDay() === 0
  );
}

export const cronUpcomingSundayForecastPayloadSchema = z
  .object({
    /** Optional explicit YYYY-MM-DD Sunday date override (must be a Sunday). Defaults to upcoming Sunday in Asia/Manila. */
    sunday_date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'sunday_date must be in YYYY-MM-DD format')
      .refine(isSundayDateString, 'sunday_date must be a valid Sunday')
      .optional(),
    /** Whether to dispatch in-app, push, and email notifications. Defaults to true. */
    notify: z.boolean().optional(),
  })
  .optional();

export type CronUpcomingSundayForecastPayload = NonNullable<
  z.infer<typeof cronUpcomingSundayForecastPayloadSchema>
>;

export interface ComputedUpcomingSundayForecast {
  sundayDate: string;
  ordinalLabel: string;
  overallTurnupRate: number;
  totalScheduled: number;
  totalExcused: number;
  totalActivePool: number;
  totalExpected: number;
  slots: UpcomingSundaySlotSummary[];
  roleDeficits: UpcomingSundayRoleDeficit[];
}

export interface ForecastPrepBrief {
  summary: string;
  keyHighlights: string[];
  usedAi: boolean;
}
