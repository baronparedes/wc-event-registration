-- Migration: 20261227150622_add_my_recruitment_assignments_rpcs.sql
-- Description: Add SECURITY DEFINER RPCs for logged-in members to list and inspect their assigned recruitment steps (Steps 2-6).
begin;

create or replace function public.list_my_recruitment_assignments () returns table (
  transaction_id uuid,
  application_id uuid,
  step_number integer,
  step_key text,
  attempt_number integer,
  transaction_status text,
  assignment_bucket text,
  scheduled_at timestamptz,
  completed_at timestamptz,
  assigned_reviewer_name text,
  applicant_full_name text,
  applicant_nickname text,
  applicant_email text,
  applicant_phone text,
  applicant_avatar_object_key text,
  desired_role text,
  confirmed_role text,
  application_status text,
  current_step integer,
  application_type text,
  survey_score integer,
  survey_total integer,
  notes_count integer
) language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_uid uuid := auth.uid();
  v_email text := lower(nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''));
  v_reviewer_ids uuid[];
begin
  if v_auth_uid is null then
    raise exception 'unauthorized';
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

  if v_reviewer_ids is null or cardinality(v_reviewer_ids) = 0 then
    return;
  end if;

  return query
  with latest_attempt_tx as (
    select distinct on (t.application_id, t.step_number, t.attempt_number)
      t.id,
      t.application_id,
      t.step_number,
      t.step_key,
      t.attempt_number,
      t.status,
      t.assigned_reviewer_id,
      t.assigned_reviewer_name,
      t.scheduled_at,
      t.completed_at,
      t.created_at
    from public.recruitment_pipeline_transactions t
    where t.step_number between 2 and 6
    order by t.application_id, t.step_number, t.attempt_number, t.created_at desc, t.id desc
  ),
  latest_step_tx as (
    select distinct on (t.application_id, t.step_number)
      t.id,
      t.application_id,
      t.step_number
    from public.recruitment_pipeline_transactions t
    where t.step_number between 2 and 6
    order by t.application_id, t.step_number, t.attempt_number desc, t.created_at desc, t.id desc
  ),
  scoped_assignments as (
    select
      lat.id as transaction_id,
      lat.application_id,
      lat.step_number,
      lat.step_key,
      lat.attempt_number,
      lat.status as transaction_status,
      case
        when lst.id = lat.id
          and lat.status in ('scheduled', 'in_progress', 'pending')
          and a.status = 'active'
        then 'upcoming'
        else 'completed'
      end as assignment_bucket,
      lat.scheduled_at,
      lat.completed_at,
      lat.assigned_reviewer_name,
      a.full_name as applicant_full_name,
      a.nickname as applicant_nickname,
      a.email as applicant_email,
      a.phone as applicant_phone,
      a.avatar_object_key as applicant_avatar_object_key,
      a.desired_role,
      a.confirmed_role,
      a.status as application_status,
      a.current_step,
      a.application_type,
      a.survey_score,
      a.survey_total,
      (
        select count(*)::integer
        from public.recruitment_step_notes n
        where n.application_id = lat.application_id
          and n.step_number = lat.step_number
      ) as notes_count,
      lat.created_at
    from latest_attempt_tx lat
    join public.recruitment_applications a
      on a.id = lat.application_id
    left join latest_step_tx lst
      on lst.application_id = lat.application_id
      and lst.step_number = lat.step_number
    where lat.assigned_reviewer_id = any(v_reviewer_ids)
      and (
        (
          lst.id = lat.id
          and lat.status in ('scheduled', 'in_progress', 'pending')
          and a.status = 'active'
        )
        or lat.status = 'completed'
      )
  )
  select
    sa.transaction_id,
    sa.application_id,
    sa.step_number,
    sa.step_key,
    sa.attempt_number,
    sa.transaction_status,
    sa.assignment_bucket,
    sa.scheduled_at,
    sa.completed_at,
    sa.assigned_reviewer_name,
    sa.applicant_full_name,
    sa.applicant_nickname,
    sa.applicant_email,
    sa.applicant_phone,
    sa.applicant_avatar_object_key,
    sa.desired_role,
    sa.confirmed_role,
    sa.application_status,
    sa.current_step,
    sa.application_type,
    sa.survey_score,
    sa.survey_total,
    sa.notes_count
  from scoped_assignments sa
  order by
    case when sa.assignment_bucket = 'upcoming' then 0 else 1 end asc,
    case when sa.assignment_bucket = 'upcoming' then sa.scheduled_at end asc nulls last,
    case when sa.assignment_bucket = 'completed' then coalesce(sa.completed_at, sa.created_at) end desc nulls last,
    sa.created_at desc;
end;
$$;

revoke
execute on function public.list_my_recruitment_assignments ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.list_my_recruitment_assignments () to authenticated,
service_role;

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
    end
  into v_survey_questions
  from public.app_settings s
  where s.key = 'recruitment';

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
