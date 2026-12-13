begin;

-- Seed missing Resend template records so all queued notification slugs are manageable in Admin Settings
insert into
  public.email_templates (
    slug,
    name,
    resend_template_id,
    required_variables
  )
values
  (
    'long-leave-request-notification',
    'Long Leave Request Notification',
    'tmpl_long_leave_request_placeholder',
    '["requester_name", "member_id", "start_date", "end_date", "services_text", "reason", "action_url", "action_text"]'::jsonb
  ),
  (
    'recruitment-stage-update',
    'Recruitment Stage Update',
    'tmpl_recruitment_stage_update_placeholder',
    '["applicant_name", "title", "message", "action_url", "action_text"]'::jsonb
  ),
  (
    'recruitment-deployment',
    'Recruitment Deployment Welcome',
    'tmpl_recruitment_deployment_placeholder',
    '["applicant_name", "role", "member_id", "message", "action_url", "action_text"]'::jsonb
  )
on conflict (slug) do nothing;

commit;
