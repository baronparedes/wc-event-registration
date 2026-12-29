begin;

-- Extend get_my_recruitment_assignment_detail to include evaluation_sheets and evaluation_templates
create or replace function public.get_my_recruitment_assignment_detail (p_application_id uuid) returns jsonb language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_uid uuid := auth.uid();
  v_email text := lower(nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''));
  v_reviewer_ids uuid[];
  v_assigned_steps integer[];
  v_application jsonb;
  v_transactions jsonb;
  v_step_notes jsonb;
  v_survey_questions jsonb;
  v_interview_template jsonb;
  v_interview_sheets jsonb;
  v_evaluation_templates jsonb;
  v_evaluation_sheets jsonb;
  v_dgroup_endorsement jsonb;
begin
  if v_auth_uid is null then
    raise exception 'unauthorized';
  end if;

  if p_application_id is null then
    raise exception 'Assignment not found';
  end if;

  select array_agg(distinct candidate.id)
  into v_reviewer_ids
  from (
    select v_auth_uid as id
    union
    select u.id
    from public.users u
    where u.auth_user_id = v_auth_uid
      or (v_email is not null and lower(u.email) = v_email)
  ) candidate;

  with latest_attempt_tx as (
    select distinct on (t.application_id, t.step_number, t.attempt_number)
      t.step_number,
      t.status,
      t.assigned_reviewer_id
    from public.recruitment_pipeline_transactions t
    where t.application_id = p_application_id
      and t.step_number between 2 and 6
    order by t.application_id, t.step_number, t.attempt_number, t.created_at desc, t.id desc
  )
  select array_agg(distinct lat.step_number order by lat.step_number)
  into v_assigned_steps
  from latest_attempt_tx lat
  where lat.assigned_reviewer_id = any(v_reviewer_ids)
    and lat.status in ('scheduled', 'in_progress', 'pending', 'completed');

  if v_assigned_steps is null or cardinality(v_assigned_steps) = 0 then
    raise exception 'Assignment not found';
  end if;

  select to_jsonb(a) - 'access_token'
  into v_application
  from public.recruitment_applications a
  where a.id = p_application_id;

  if v_application is null then
    raise exception 'Assignment not found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(tx)), '[]'::jsonb)
  into v_transactions
  from (
    select t.*
    from public.recruitment_pipeline_transactions t
    where t.application_id = p_application_id
    order by t.created_at desc, t.step_number desc, t.attempt_number desc
  ) tx;

  select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb)
  into v_step_notes
  from (
    select note.*
    from public.recruitment_step_notes note
    where note.application_id = p_application_id
    order by note.created_at asc
  ) n;

  select
    case
      when jsonb_typeof(s.value -> 'survey_questions') = 'array'
      then s.value -> 'survey_questions'
      else '[]'::jsonb
    end,
    case
      when jsonb_typeof(s.value -> 'interview_template') = 'object'
      then s.value -> 'interview_template'
      else null
    end,
    case
      when jsonb_typeof(s.value -> 'evaluation_templates') = 'object'
      then s.value -> 'evaluation_templates'
      else null
    end
  into v_survey_questions, v_interview_template, v_evaluation_templates
  from public.app_settings s
  where s.key = 'recruitment';

  select coalesce(jsonb_agg(to_jsonb(sheet)), '[]'::jsonb)
  into v_interview_sheets
  from (
    select s.*
    from public.recruitment_interview_sheets s
    where s.application_id = p_application_id
    order by s.attempt_number desc
  ) sheet;

  select coalesce(jsonb_agg(to_jsonb(sheet)), '[]'::jsonb)
  into v_evaluation_sheets
  from (
    select s.*
    from public.recruitment_evaluation_sheets s
    where s.application_id = p_application_id
    order by s.attempt_number desc
  ) sheet;

  select jsonb_build_object(
    'approval_id', ar.id,
    'status', ar.status,
    'decision_notes', ar.decision_notes,
    'decided_at', ar.decided_at,
    'decided_by_email', ar.decided_by_email,
    'assigned_to_email', ar.assigned_to_email,
    'created_at', ar.created_at,
    'attestation_answers',
      case
        when ar.metadata is not null and jsonb_typeof(ar.metadata -> 'attestation_answers') = 'object'
        then ar.metadata -> 'attestation_answers'
        else null
      end
  )
  into v_dgroup_endorsement
  from public.approval_requests ar
  where ar.entity_type = 'recruitment_endorsement'
    and ar.entity_id = p_application_id
  order by ar.created_at desc
  limit 1;

  return jsonb_build_object(
    'application', v_application,
    'transactions', v_transactions,
    'step_notes', v_step_notes,
    'survey_questions', coalesce(v_survey_questions, '[]'::jsonb),
    'interview_template', v_interview_template,
    'interview_sheets', coalesce(v_interview_sheets, '[]'::jsonb),
    'evaluation_templates', v_evaluation_templates,
    'evaluation_sheets', coalesce(v_evaluation_sheets, '[]'::jsonb),
    'dgroup_endorsement', v_dgroup_endorsement,
    'assigned_steps', to_jsonb(v_assigned_steps)
  );
end;
$$;

revoke
execute on function public.get_my_recruitment_assignment_detail (uuid)
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_my_recruitment_assignment_detail (uuid) to authenticated,
service_role;

commit;
