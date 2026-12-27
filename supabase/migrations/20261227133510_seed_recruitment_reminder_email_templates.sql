begin;

insert into
  public.email_templates (
    slug,
    name,
    resend_template_id,
    required_variables
  )
values
  (
    'recruitment-activity-reminder',
    'Recruitment Activity Reminder (Applicant)',
    'tmpl_recruitment_activity_reminder_placeholder',
    '["applicant_name", "step_label", "activity_date", "activity_time", "role", "coach_name", "message", "action_url", "action_text"]'::jsonb
  ),
  (
    'recruitment-coach-reminder',
    'Recruitment Activity Reminder (Assigned Coach)',
    'tmpl_recruitment_coach_reminder_placeholder',
    '["coach_name", "sunday_date", "sunday_label", "session_count", "sessions_html", "action_url", "action_text"]'::jsonb
  ),
  (
    'recruitment-upcoming-digest',
    'Upcoming Recruitment Activities Digest (Admin)',
    'tmpl_recruitment_upcoming_digest_placeholder',
    '["sunday_date", "sunday_label", "total_sessions", "unassigned_count", "step_summary_html", "unassigned_notice_html", "sessions_table_html", "action_url", "action_text"]'::jsonb
  )
on conflict (slug) do nothing;

commit;
