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
    'recruitment-agent-follow-up',
    'Recruitment Follow-Up (Hub AI Agent)',
    'tmpl_recruitment_agent_follow_up_placeholder',
    '["applicant_name", "title", "message", "message_html", "action_url", "action_text"]'::jsonb
  )
on conflict (slug) do nothing;

commit;
