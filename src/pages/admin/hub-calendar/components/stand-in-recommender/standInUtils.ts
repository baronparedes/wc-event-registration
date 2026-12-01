import type { TimeSlot } from '@/hooks/domain/members';
import type { RecommendStandInResponse } from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';

export type ChannelTab = 'viber' | 'sms' | 'email';

export function formatServiceSlot(slot: TimeSlot): string {
  switch (slot) {
    case '9AM':
      return '9:00 AM';
    case '12NN':
      return '12:00 NN';
    case '3PM':
      return '3:00 PM';
    default:
      return slot;
  }
}

export function formatDisplayDate(isoDateStr: string): string {
  try {
    const parts = isoDateStr.split('-');
    if (parts.length !== 3) return isoDateStr;
    const year = Number(parts[0]);
    const monthIndex = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    const d = new Date(year, monthIndex, day);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoDateStr;
  }
}

export function cleanPhoneNumber(phone?: string | null): string {
  if (!phone) return '';
  let cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('09') && cleaned.length === 11) {
    cleaned = `63${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function getPersonalizedStandInMessage(params: {
  recommendationData: RecommendStandInResponse | null;
  activeChannel: ChannelTab;
  targetDate: string;
  timeSlot: TimeSlot;
  role: string;
  member?: AdminMember | null;
}): { text: string; subject: string } {
  const { recommendationData, activeChannel, targetDate, timeSlot, role, member } = params;
  if (!recommendationData) return { text: '', subject: '' };

  const volunteerName = member?.nickname || member?.first_name || 'Volunteer';
  const formattedDate = formatDisplayDate(targetDate);
  const formattedSlot = formatServiceSlot(timeSlot);

  const replacePlaceholders = (template: string) =>
    template
      .replaceAll('{{volunteer_name}}', volunteerName)
      .replaceAll('{{service_date}}', formattedDate)
      .replaceAll('{{service_time}}', formattedSlot)
      .replaceAll('{{role}}', role);

  if (activeChannel === 'sms') {
    return {
      text: replacePlaceholders(recommendationData.invitations.sms),
      subject: '',
    };
  }

  if (activeChannel === 'email') {
    return {
      text: replacePlaceholders(recommendationData.invitations.email.body),
      subject: replacePlaceholders(recommendationData.invitations.email.subject),
    };
  }

  const viberTemplate =
    recommendationData.invitations.viber || recommendationData.invitations.whatsapp || '';
  return {
    text: replacePlaceholders(viberTemplate),
    subject: '',
  };
}
