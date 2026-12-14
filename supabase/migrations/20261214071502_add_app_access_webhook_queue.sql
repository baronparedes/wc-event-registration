begin;

-- 1. Create PGMQ queues for revocation webhooks and dead-letter archive
do $$
begin
  if not exists (select 1 from pgmq.meta where queue_name = 'app_access_webhooks') then
    perform pgmq.create('app_access_webhooks');
  end if;
  if not exists (select 1 from pgmq.meta where queue_name = 'app_access_webhooks_dlq') then
    perform pgmq.create('app_access_webhooks_dlq');
  end if;
exception when others then
  null;
end $$;

-- 2. Trigger the webhook dispatcher Edge Function via pg_net (non-blocking)
create or replace function public.trigger_app_access_webhook_dispatcher () returns void language plpgsql security definer
set
  search_path = public as $$
declare
  v_project_url text;
  v_cron_key text;
begin
  begin
    select decrypted_secret into v_project_url
    from vault.decrypted_secrets
    where name = 'project_url'
    limit 1;
  exception when others then
    v_project_url := null;
  end;

  v_project_url := coalesce(v_project_url, current_setting('app.settings.project_url', true));

  begin
    select decrypted_secret into v_cron_key
    from vault.decrypted_secrets
    where name = 'cron_role_key'
    limit 1;
  exception when others then
    v_cron_key := null;
  end;

  v_cron_key := coalesce(v_cron_key, current_setting('app.settings.cron_role_key', true));

  if v_project_url is null or v_project_url = '' or v_cron_key is null or v_cron_key = '' then
    return;
  end if;

  begin
    perform net.http_post(
      url := v_project_url || '/functions/v1/dispatch-app-access-webhooks',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Cron-Key', v_cron_key
      ),
      body := '{}'::jsonb
    );
  exception when others then
    null;
  end;
end;
$$;

revoke
execute on function public.trigger_app_access_webhook_dispatcher ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.trigger_app_access_webhook_dispatcher () to service_role;

-- 3. Enqueue an access.revoked webhook event if the app has a webhook_url configured
create or replace function public.enqueue_app_access_webhook (
  p_app_slug text,
  p_auth_user_id uuid,
  p_user_id uuid,
  p_reason text
) returns bigint language plpgsql security definer
set
  search_path = public,
  pgmq as $$
declare
  v_webhook_url text;
  v_msg_id bigint;
  v_payload jsonb;
begin
  if p_auth_user_id is null then
    return null;
  end if;

  select ca.webhook_url into v_webhook_url
  from public.connected_apps ca
  where ca.slug = p_app_slug;

  if v_webhook_url is null or trim(v_webhook_url) = '' then
    return null;
  end if;

  v_payload := jsonb_build_object(
    'event_id', gen_random_uuid()::text,
    'event', 'access.revoked',
    'app', p_app_slug,
    'auth_user_id', p_auth_user_id::text,
    'user_id', p_user_id::text,
    'reason', p_reason,
    'occurred_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );

  select pgmq.send('app_access_webhooks', v_payload) into v_msg_id;
  perform public.trigger_app_access_webhook_dispatcher();
  return v_msg_id;
end;
$$;

revoke
execute on function public.enqueue_app_access_webhook (text, uuid, uuid, text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.enqueue_app_access_webhook (text, uuid, uuid, text) to service_role;

-- 4. Queue consumer RPCs (service_role only)
create or replace function public.pop_app_access_webhooks (batch_size int default 10) returns table (
  msg_id bigint,
  read_ct int,
  enqueued_at timestamptz,
  vt timestamptz,
  message jsonb
) language plpgsql security definer
set
  search_path = public,
  pgmq as $$
begin
  return query
  select
    queue_message.msg_id,
    queue_message.read_ct,
    queue_message.enqueued_at,
    queue_message.vt,
    queue_message.message
  from pgmq.read('app_access_webhooks', 30, batch_size) as queue_message;
end;
$$;

revoke
execute on function public.pop_app_access_webhooks (int)
from
  public,
  anon,
  authenticated;

grant
execute on function public.pop_app_access_webhooks (int) to service_role;

create or replace function public.archive_app_access_webhook (message_id bigint) returns boolean language plpgsql security definer
set
  search_path = public,
  pgmq as $$
declare
  v_archived boolean;
begin
  select pgmq.archive('app_access_webhooks', message_id) into v_archived;
  return v_archived;
end;
$$;

revoke
execute on function public.archive_app_access_webhook (bigint)
from
  public,
  anon,
  authenticated;

grant
execute on function public.archive_app_access_webhook (bigint) to service_role;

create or replace function public.move_app_access_webhook_to_dlq (
  message_id bigint,
  payload jsonb,
  failure_reason text
) returns boolean language plpgsql security definer
set
  search_path = public,
  pgmq as $$
declare
  v_archived boolean;
begin
  perform pgmq.send(
    'app_access_webhooks_dlq',
    jsonb_build_object(
      'original_msg_id', message_id,
      'payload', payload,
      'failure_reason', failure_reason,
      'moved_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )
  );
  select pgmq.archive('app_access_webhooks', message_id) into v_archived;
  return v_archived;
end;
$$;

revoke
execute on function public.move_app_access_webhook_to_dlq (bigint, jsonb, text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.move_app_access_webhook_to_dlq (bigint, jsonb, text) to service_role;

-- 5. Helper to resolve auth_user_id for a member row
create or replace function public.resolve_member_auth_user_id_for_webhook (p_auth_user_id uuid, p_email text) returns uuid language plpgsql security definer
set
  search_path = public,
  auth as $$
declare
  v_resolved uuid;
begin
  if p_auth_user_id is not null then
    return p_auth_user_id;
  end if;

  if p_email is null or trim(p_email) = '' then
    return null;
  end if;

  select au.id into v_resolved
  from auth.users au
  where lower(au.email) = lower(p_email)
  limit 1;

  return v_resolved;
end;
$$;

revoke
execute on function public.resolve_member_auth_user_id_for_webhook (uuid, text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.resolve_member_auth_user_id_for_webhook (uuid, text) to service_role;

-- 6. Trigger A: Grant disabled or deleted
create or replace function public.tr_fn_app_access_grants_revoke_webhook () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_user_id uuid;
  v_email text;
begin
  if TG_OP = 'UPDATE' and old.enabled = true and new.enabled = false then
    select u.auth_user_id, u.email into v_auth_user_id, v_email
    from public.users u
    where u.id = new.user_id;

    v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(v_auth_user_id, v_email);
    perform public.enqueue_app_access_webhook(new.app_slug, v_auth_user_id, new.user_id, 'not_granted');
  elsif TG_OP = 'DELETE' and old.enabled = true then
    select u.auth_user_id, u.email into v_auth_user_id, v_email
    from public.users u
    where u.id = old.user_id;

    v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(v_auth_user_id, v_email);
    perform public.enqueue_app_access_webhook(old.app_slug, v_auth_user_id, old.user_id, 'not_granted');
  end if;

  return null;
end;
$$;

drop trigger if exists tr_app_access_grants_revoke_webhook on public.app_access_grants;

create trigger tr_app_access_grants_revoke_webhook
after update or delete on public.app_access_grants for each row
execute function public.tr_fn_app_access_grants_revoke_webhook ();

-- 7. Trigger B: Member soft-deleted (is_active -> false, including sheet sync) or hard-deleted
create or replace function public.tr_fn_users_inactive_revoke_webhook () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_user_id uuid;
  v_grant record;
begin
  if TG_OP = 'UPDATE' then
    if coalesce(old.is_active, false) = true and coalesce(new.is_active, false) = false then
      v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(new.auth_user_id, new.email);
      if v_auth_user_id is not null then
        for v_grant in
          select g.app_slug
          from public.app_access_grants g
          where g.user_id = new.id
            and g.enabled = true
        loop
          perform public.enqueue_app_access_webhook(v_grant.app_slug, v_auth_user_id, new.id, 'inactive_member');
        end loop;
      end if;
    end if;
    return new;
  elsif TG_OP = 'DELETE' then
    v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(old.auth_user_id, old.email);
    if v_auth_user_id is not null then
      for v_grant in
        select g.app_slug
        from public.app_access_grants g
        where g.user_id = old.id
          and g.enabled = true
      loop
        perform public.enqueue_app_access_webhook(v_grant.app_slug, v_auth_user_id, old.id, 'inactive_member');
      end loop;
    end if;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists tr_users_inactive_revoke_webhook on public.users;

create trigger tr_users_inactive_revoke_webhook
before update of is_active or delete on public.users for each row
execute function public.tr_fn_users_inactive_revoke_webhook ();

-- 8. Trigger C: Connected app deactivated (is_active -> false) -> bulk revoke webhooks
create or replace function public.tr_fn_connected_apps_disabled_revoke_webhook () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_row record;
  v_auth_user_id uuid;
begin
  if old.is_active = true and new.is_active = false then
    for v_row in
      select g.user_id, u.auth_user_id, u.email
      from public.app_access_grants g
      join public.users u on u.id = g.user_id
      where g.app_slug = new.slug
        and g.enabled = true
    loop
      v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(v_row.auth_user_id, v_row.email);
      perform public.enqueue_app_access_webhook(new.slug, v_auth_user_id, v_row.user_id, 'app_disabled');
    end loop;
  end if;

  return null;
end;
$$;

drop trigger if exists tr_connected_apps_disabled_revoke_webhook on public.connected_apps;

create trigger tr_connected_apps_disabled_revoke_webhook
after update of is_active on public.connected_apps for each row
execute function public.tr_fn_connected_apps_disabled_revoke_webhook ();

commit;
