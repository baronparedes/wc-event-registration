/**
 * Canonical registry of all queued email template slugs and their Resend Mustache variable contracts.
 *
 * Every slug with a non-null `htmlFile` MUST have a matching source-controlled Resend HTML template
 * in `email-templates/<slug>.html` and a seeded row in `public.email_templates`.
 */
export const EMAIL_TEMPLATE_SLUGS = {
  VOLUNTEER_SCHEDULE: 'volunteer-schedule',
  BROADCAST: 'broadcast',
  SUNDAY_EXECUTIVE_DEBRIEF: 'sunday-executive-debrief',
  APPROVAL_REVIEW_REQUEST: 'approval-review-request',
  APPROVAL_OUTCOME_NOTIFICATION: 'approval-outcome-notification',
  RECRUITMENT_APPLICATION_RECEIVED: 'recruitment-application-received',
  LONG_LEAVE_REQUEST_NOTIFICATION: 'long-leave-request-notification',
  RECRUITMENT_STAGE_UPDATE: 'recruitment-stage-update',
  RECRUITMENT_DEPLOYMENT: 'recruitment-deployment',
  UPCOMING_SUNDAY_FORECAST: 'upcoming-sunday-forecast',
} as const;

export type EmailTemplateSlug = (typeof EMAIL_TEMPLATE_SLUGS)[keyof typeof EMAIL_TEMPLATE_SLUGS];

export interface EmailTemplateContract {
  readonly slug: EmailTemplateSlug;
  /** Filename under top-level `email-templates/` (null if hosted exclusively in Resend). */
  readonly htmlFile: string | null;
  /** Mustache variable names emitted in `metadata` and supported by the Resend HTML template. */
  readonly variables: readonly string[];
}

export const EMAIL_TEMPLATE_CONTRACTS: Record<EmailTemplateSlug, EmailTemplateContract> = {
  [EMAIL_TEMPLATE_SLUGS.VOLUNTEER_SCHEDULE]: {
    slug: EMAIL_TEMPLATE_SLUGS.VOLUNTEER_SCHEDULE,
    htmlFile: 'volunteer-schedule.html',
    variables: [
      'user_id',
      'first_name',
      'service_times',
      'sunday_date',
      'sunday_label',
      'profile_url',
      'target_url',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.BROADCAST]: {
    slug: EMAIL_TEMPLATE_SLUGS.BROADCAST,
    htmlFile: 'broadcast.html',
    variables: [
      'broadcast_title',
      'title',
      'broadcast_message',
      'message',
      'broadcast_message_html',
      'message_html',
      'url',
      'action_url',
      'action_text',
      'target_type',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.SUNDAY_EXECUTIVE_DEBRIEF]: {
    slug: EMAIL_TEMPLATE_SLUGS.SUNDAY_EXECUTIVE_DEBRIEF,
    htmlFile: 'sunday-executive-debrief.html',
    variables: [
      'broadcast_title',
      'title',
      'broadcast_message',
      'message',
      'url',
      'action_url',
      'action_text',
      'target_type',
      'sunday_date',
      'turnup_rate',
      'turnup_rate_num',
      'peak_slot',
      'total_committed',
      'total_present',
      'total_walk_ins',
      'unique_volunteers',
      'summary',
      'key_highlights',
      'key_highlights_html',
      'highlights_html',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.APPROVAL_REVIEW_REQUEST]: {
    slug: EMAIL_TEMPLATE_SLUGS.APPROVAL_REVIEW_REQUEST,
    htmlFile: 'approval-review-request.html',
    variables: [
      'target_type',
      'approval_id',
      'access_token',
      'subject_title',
      'heading',
      'description',
      'review_url',
      'action_url',
      'action_text',
      'details_html',
      'form_title',
      'applicant_name',
      'requirement_label',
      'applicant_email',
      'submitted_at',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.APPROVAL_OUTCOME_NOTIFICATION]: {
    slug: EMAIL_TEMPLATE_SLUGS.APPROVAL_OUTCOME_NOTIFICATION,
    htmlFile: 'approval-outcome-notification.html',
    variables: [
      'target_type',
      'approval_id',
      'decision',
      'decision_label',
      'title',
      'requester_name',
      'notes',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.RECRUITMENT_APPLICATION_RECEIVED]: {
    slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_APPLICATION_RECEIVED,
    htmlFile: 'recruitment-application-received.html',
    variables: [
      'target_type',
      'application_id',
      'first_name',
      'full_name',
      'desired_role',
      'tracking_url',
      'action_url',
      'url',
      'access_token',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.LONG_LEAVE_REQUEST_NOTIFICATION]: {
    slug: EMAIL_TEMPLATE_SLUGS.LONG_LEAVE_REQUEST_NOTIFICATION,
    htmlFile: 'long-leave-request-notification.html',
    variables: [
      'target_type',
      'excuse_id',
      'approval_id',
      'requester_name',
      'member_id',
      'start_date',
      'end_date',
      'services',
      'services_text',
      'reason',
      'action_url',
      'action_text',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.RECRUITMENT_STAGE_UPDATE]: {
    slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_STAGE_UPDATE,
    htmlFile: 'recruitment-stage-update.html',
    variables: [
      'target_type',
      'application_id',
      'applicant_name',
      'title',
      'message',
      'action_url',
      'action_text',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.RECRUITMENT_DEPLOYMENT]: {
    slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_DEPLOYMENT,
    htmlFile: 'recruitment-deployment.html',
    variables: [
      'target_type',
      'application_id',
      'applicant_name',
      'role',
      'member_id',
      'message',
      'action_url',
      'action_text',
    ],
  },
  [EMAIL_TEMPLATE_SLUGS.UPCOMING_SUNDAY_FORECAST]: {
    slug: EMAIL_TEMPLATE_SLUGS.UPCOMING_SUNDAY_FORECAST,
    htmlFile: 'upcoming-sunday-forecast.html',
    variables: [
      'broadcast_title',
      'title',
      'target_type',
      'sunday_date',
      'ordinal_label',
      'overall_turnup_rate',
      'total_scheduled',
      'total_excused',
      'total_expected',
      'summary',
      'key_highlights',
      'key_highlights_html',
      'slot_breakdown_html',
      'deficit_summary_html',
      'volunteer_roster_html',
      'url',
      'action_url',
      'action_text',
    ],
  },
};
