-- Migration: Add get_my_assigned_approvals RPC for authenticated members and non-admin roles
begin;

create or replace function public.get_my_assigned_approvals () returns jsonb language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_auth_uid uuid := auth.uid();
  v_email text := nullif(lower(btrim(coalesce(auth.jwt() ->> 'email', ''))), '');
  v_admin_role text;
  v_member_user_id uuid;
  v_member_role text;
begin
  if v_auth_uid is null then
    raise exception 'unauthorized';
  end if;

  select a.role::text
  into v_admin_role
  from public.admins a
  where a.auth_user_id = v_auth_uid
  limit 1;

  if v_email is not null then
    select u.id, nullif(btrim(u.role), '')
    into v_member_user_id, v_member_role
    from public.users u
    where u.email is not null
      and lower(btrim(u.email)) = v_email
    limit 1;
  end if;

  return coalesce(
    (
      select jsonb_agg(item order by sort_pending asc, sort_created desc)
      from (
        select
          jsonb_build_object(
            'id', ar.id,
            'entity_type', ar.entity_type,
            'entity_id', ar.entity_id,
            'status', ar.status,
            'title', ar.title,
            'summary', ar.summary,
            'requester_user_id', ar.requester_user_id,
            'requester_name', ar.requester_name,
            'requester_email', ar.requester_email,
            'requester_avatar_object_key', coalesce(req_u.avatar_object_key, ar.metadata ->> 'avatar_object_key'),
            'assigned_to_email', ar.assigned_to_email,
            'assigned_to_user_id', ar.assigned_to_user_id,
            'assigned_to_role', ar.assigned_to_role,
            'decided_by_user_id', ar.decided_by_user_id,
            'decided_by_email', ar.decided_by_email,
            'decided_at', ar.decided_at,
            'decision_notes', ar.decision_notes,
            'access_token', ar.access_token,
            'token_expires_at', ar.token_expires_at,
            'token_used_at', ar.token_used_at,
            'metadata', ar.metadata,
            'created_at', ar.created_at,
            'updated_at', ar.updated_at
          ) as item,
          case when ar.status = 'pending' then 0 else 1 end as sort_pending,
          ar.created_at as sort_created
        from public.approval_requests ar
        left join public.users req_u on req_u.id = ar.requester_user_id
        where
          (
            v_email is not null
            and ar.assigned_to_email is not null
            and lower(btrim(ar.assigned_to_email)) = v_email
          )
          or (
            ar.assigned_to_user_id is not null
            and (
              ar.assigned_to_user_id = v_auth_uid
              or (v_member_user_id is not null and ar.assigned_to_user_id = v_member_user_id)
            )
          )
          or (
            ar.assigned_to_role is not null
            and (
              (
                v_admin_role is not null
                and lower(btrim(ar.assigned_to_role)) = lower(btrim(v_admin_role))
              )
              or (
                v_member_role is not null
                and position(lower(btrim(ar.assigned_to_role)) in lower(v_member_role)) > 0
              )
            )
          )
      ) matched
    ),
    '[]'::jsonb
  );
end;
$$;

revoke
execute on function public.get_my_assigned_approvals ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_my_assigned_approvals () to authenticated,
service_role;

commit;
