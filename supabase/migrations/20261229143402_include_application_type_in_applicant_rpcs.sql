-- Migration: Include application_type and source_member_role in applicant portal RPCs
begin;

create or replace function public.get_my_recruitment_application () returns jsonb language plpgsql security definer
set
  search_path = public as $$
declare
  v_application public.recruitment_applications%rowtype;
  v_approval_status text;
  v_timeline jsonb;
begin
  if auth.uid() is null then
    return null;
  end if;

  select application.*
  into v_application
  from public.recruitment_applications application
  where application.auth_user_id = auth.uid()
    or lower(application.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  order by
    case when application.status in ('active', 'archived', 'on_hold') then 0 else 1 end,
    application.created_at desc
  limit 1
  for update;

  if not found then
    return null;
  end if;

  if v_application.auth_user_id is null then
    update public.recruitment_applications
    set auth_user_id = auth.uid()
    where id = v_application.id;
  end if;

  select approval.status::text
  into v_approval_status
  from public.approval_requests approval
  where approval.id = v_application.dgroup_approval_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'step_number', transaction.step_number,
        'step_key', transaction.step_key,
        'attempt_number', transaction.attempt_number,
        'status', transaction.status,
        'transaction_type', transaction.transaction_type,
        'scheduled_at', transaction.scheduled_at,
        'completed_at', transaction.completed_at,
        'assigned_reviewer_name', transaction.assigned_reviewer_name,
        'applicant_visible_notes', null,
        'created_at', transaction.created_at
      )
      order by transaction.created_at
    ),
    '[]'::jsonb
  )
  into v_timeline
  from public.recruitment_pipeline_transactions transaction
  where transaction.application_id = v_application.id;

  return jsonb_build_object(
    'id', v_application.id,
    'application_type', v_application.application_type,
    'source_member_role', v_application.source_member_role,
    'email', v_application.email,
    'first_name', v_application.first_name,
    'last_name', v_application.last_name,
    'full_name', v_application.full_name,
    'nickname', v_application.nickname,
    'avatar_object_key', v_application.avatar_object_key,
    'desired_role', v_application.desired_role,
    'confirmed_role', v_application.confirmed_role,
    'current_step', v_application.current_step,
    'status', v_application.status,
    'dgroup_approval_status', v_approval_status,
    'dgroup_leader_name', coalesce(v_application.dgroup_info ->> 'leader_name', ''),
    'vmt_registered', coalesce(v_application.vmt_registered, false),
    'service_commitments', coalesce(v_application.service_commitments, '{}'::jsonb),
    'assigned_rfid_member_id', v_application.assigned_rfid_member_id,
    'deployed_at', v_application.deployed_at,
    'transactions', v_timeline
  );
end;
$$;

revoke
execute on function public.get_my_recruitment_application ()
from
  public,
  anon;

grant
execute on function public.get_my_recruitment_application () to authenticated,
service_role;

create or replace function public.get_recruitment_application_by_token (p_token text) returns jsonb language plpgsql security definer
set
  search_path = public as $$
declare
  v_application public.recruitment_applications%rowtype;
  v_approval_status text;
  v_timeline jsonb;
begin
  if p_token is null or trim(p_token) = '' then
    return null;
  end if;

  select application.*
  into v_application
  from public.recruitment_applications application
  where application.access_token = trim(p_token)
  limit 1;

  if not found then
    return null;
  end if;

  -- Expire if application is deployed, archived, or declined
  if v_application.status in ('deployed', 'archived', 'declined') then
    return jsonb_build_object(
      'expired', true,
      'status', v_application.status
    );
  end if;

  select approval.status::text
  into v_approval_status
  from public.approval_requests approval
  where approval.id = v_application.dgroup_approval_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'step_number', transaction.step_number,
        'step_key', transaction.step_key,
        'attempt_number', transaction.attempt_number,
        'status', transaction.status,
        'transaction_type', transaction.transaction_type,
        'scheduled_at', transaction.scheduled_at,
        'completed_at', transaction.completed_at,
        'assigned_reviewer_name', transaction.assigned_reviewer_name,
        'applicant_visible_notes', null,
        'created_at', transaction.created_at
      )
      order by transaction.created_at
    ),
    '[]'::jsonb
  )
  into v_timeline
  from public.recruitment_pipeline_transactions transaction
  where transaction.application_id = v_application.id;

  return jsonb_build_object(
    'expired', false,
    'id', v_application.id,
    'application_type', v_application.application_type,
    'source_member_role', v_application.source_member_role,
    'email', v_application.email,
    'first_name', v_application.first_name,
    'last_name', v_application.last_name,
    'full_name', v_application.full_name,
    'nickname', v_application.nickname,
    'avatar_object_key', v_application.avatar_object_key,
    'desired_role', v_application.desired_role,
    'confirmed_role', v_application.confirmed_role,
    'current_step', v_application.current_step,
    'status', v_application.status,
    'dgroup_approval_status', v_approval_status,
    'dgroup_leader_name', coalesce(v_application.dgroup_info ->> 'leader_name', ''),
    'vmt_registered', coalesce(v_application.vmt_registered, false),
    'service_commitments', coalesce(v_application.service_commitments, '{}'::jsonb),
    'assigned_rfid_member_id', v_application.assigned_rfid_member_id,
    'deployed_at', v_application.deployed_at,
    'transactions', v_timeline
  );
end;
$$;

revoke
execute on function public.get_recruitment_application_by_token (p_token text)
from
  public;

grant
execute on function public.get_recruitment_application_by_token (p_token text) to anon,
authenticated,
service_role;

commit;
