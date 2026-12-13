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
    'upcoming-sunday-forecast',
    'Upcoming Sunday Schedule & Forecast',
    'tmpl_upcoming_sunday_forecast_placeholder',
    '["sunday_date", "ordinal_label", "overall_turnup_rate", "total_scheduled", "total_excused", "total_expected", "summary", "key_highlights_html", "slot_breakdown_html", "deficit_summary_html", "volunteer_roster_html", "action_url", "action_text"]'::jsonb
  )
on conflict (slug) do nothing;

commit;
