import { EMAIL_TEMPLATE_SLUGS } from '../_shared/emailTemplates/index.ts';
import type { EmailQueuePayload, NotificationCategory } from './types.ts';

export function resolveNotificationCategory(payload: EmailQueuePayload): NotificationCategory {
  if (payload.category === 'approval') {
    return 'approval';
  }
  if (
    payload.category === 'sunday_reminder' ||
    payload.template_slug === EMAIL_TEMPLATE_SLUGS.VOLUNTEER_SCHEDULE
  ) {
    return 'sunday_reminder';
  }
  if (
    payload.category === 'broadcast' ||
    payload.metadata?.target_type !== undefined ||
    payload.metadata?.broadcast_title !== undefined
  ) {
    return 'broadcast';
  }
  return payload.metadata?.sunday_date ? 'sunday_reminder' : 'broadcast';
}
