-- Migration: Preserve admin actor identity on immutable admin_audit_logs when revoking admin roles
begin;

-- 1. Add immutable actor identity columns to admin_audit_logs
alter table public.admin_audit_logs
add column if not exists actor_auth_user_id uuid,
add column if not exists actor_email text;

create index if not exists idx_admin_audit_logs_actor_auth_user_id on public.admin_audit_logs (actor_auth_user_id)
where
  actor_auth_user_id is not null;

-- 2. Backfill existing audit log rows while temporarily bypassing immutability inside this transaction
alter table public.admin_audit_logs disable trigger tr_admin_audit_logs_immutable;

update public.admin_audit_logs l
set
  actor_auth_user_id = coalesce(l.actor_auth_user_id, a.auth_user_id),
  actor_email = coalesce(l.actor_email, u.email::text)
from
  public.admins a
  left join auth.users u on u.id = a.auth_user_id
where
  l.admin_id = a.id
  and (
    l.actor_auth_user_id is null
    or l.actor_email is null
  );

alter table public.admin_audit_logs enable trigger tr_admin_audit_logs_immutable;

-- 3. Drop ON DELETE SET NULL FK so historical admin_id is never mutated or erased when a role is revoked
alter table public.admin_audit_logs
drop constraint if exists admin_audit_logs_admin_id_fkey;

-- 4. Auto-populate actor_auth_user_id and actor_email on every future audit log insert
create or replace function public.populate_admin_audit_log_actor () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_user_id uuid;
  v_email text;
begin
  if new.admin_id is not null and (new.actor_auth_user_id is null or new.actor_email is null) then
    select a.auth_user_id, u.email::text
    into v_auth_user_id, v_email
    from public.admins a
    left join auth.users u on u.id = a.auth_user_id
    where a.id = new.admin_id;

    new.actor_auth_user_id := coalesce(new.actor_auth_user_id, v_auth_user_id);
    new.actor_email := coalesce(new.actor_email, v_email);
  end if;

  if new.actor_auth_user_id is null then
    new.actor_auth_user_id := auth.uid();
  end if;

  if new.actor_email is null then
    new.actor_email := nullif(auth.jwt() ->> 'email', '');
  end if;

  return new;
end;
$$;

drop trigger if exists tr_admin_audit_logs_populate_actor on public.admin_audit_logs;

create trigger tr_admin_audit_logs_populate_actor
before insert on public.admin_audit_logs for each row
execute function public.populate_admin_audit_log_actor ();

commit;
