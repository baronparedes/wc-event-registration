begin;

-- 1. Add correlation and attribution columns to public.admin_audit_logs
alter table public.admin_audit_logs
add column if not exists request_id text,
add column if not exists source text not null default 'trigger',
add column if not exists actor_role text;

alter table public.admin_audit_logs
drop constraint if exists admin_audit_logs_source_check;

alter table public.admin_audit_logs
add constraint admin_audit_logs_source_check check (
  source in ('trigger', 'edge_function', 'cron', 'system')
);

-- 2. Backfill actor_role for historical rows where the admin record still exists
alter table public.admin_audit_logs disable trigger tr_admin_audit_logs_immutable;

update public.admin_audit_logs l
set
  actor_role = coalesce(l.actor_role, a.role)
from
  public.admins a
where
  l.admin_id = a.id
  and l.actor_role is null;

alter table public.admin_audit_logs enable trigger tr_admin_audit_logs_immutable;

-- 3. Enhance populate_admin_audit_log_actor() to snapshot actor_role, request_id, and source
create or replace function public.populate_admin_audit_log_actor () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_user_id uuid;
  v_email text;
  v_role text;
  v_headers jsonb;
  v_header_request_id text;
  v_caller_type text;
begin
  if new.admin_id is not null and (
    new.actor_auth_user_id is null
    or new.actor_email is null
    or new.actor_role is null
  ) then
    select a.auth_user_id, u.email::text, a.role
    into v_auth_user_id, v_email, v_role
    from public.admins a
    left join auth.users u on u.id = a.auth_user_id
    where a.id = new.admin_id;

    new.actor_auth_user_id := coalesce(new.actor_auth_user_id, v_auth_user_id);
    new.actor_email := coalesce(new.actor_email, v_email);
    new.actor_role := coalesce(new.actor_role, v_role);
  end if;

  if new.actor_auth_user_id is null then
    new.actor_auth_user_id := auth.uid();
  end if;

  if new.actor_email is null then
    new.actor_email := nullif(auth.jwt() ->> 'email', '');
  end if;

  if new.actor_role is null and new.actor_auth_user_id is not null then
    select a.role
    into v_role
    from public.admins a
    where a.auth_user_id = new.actor_auth_user_id
    limit 1;

    new.actor_role := coalesce(new.actor_role, v_role);
  end if;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;

  if v_headers is not null then
    if new.request_id is null then
      v_header_request_id := nullif(btrim(v_headers ->> 'x-request-id'), '');
      if v_header_request_id is not null then
        new.request_id := v_header_request_id;
      end if;
    end if;

    v_caller_type := nullif(btrim(v_headers ->> 'x-caller-type'), '');
    if new.source = 'trigger' then
      if v_caller_type = 'cron' then
        new.source := 'cron';
      elsif v_caller_type = 'sync' then
        new.source := 'system';
      end if;
    end if;
  end if;

  if new.source is null then
    new.source := 'trigger';
  end if;

  return new;
end;
$$;

drop trigger if exists tr_admin_audit_logs_populate_actor on public.admin_audit_logs;

create trigger tr_admin_audit_logs_populate_actor
before insert on public.admin_audit_logs for each row
execute function public.populate_admin_audit_log_actor ();

-- 4. Add UI & correlation query indexes
create index if not exists idx_admin_audit_logs_action_created on public.admin_audit_logs (action, created_at desc);

create index if not exists idx_admin_audit_logs_actor_email_created on public.admin_audit_logs (actor_email, created_at desc)
where
  actor_email is not null;

create index if not exists idx_admin_audit_logs_request_id on public.admin_audit_logs (request_id)
where
  request_id is not null;

commit;
