begin;

-- 1. Audit trigger for public.connected_apps
create or replace function public.audit_connected_apps_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'create_connected_app';
    v_metadata := jsonb_build_object(
      'app_slug', new.slug,
      'name', new.name,
      'is_active', new.is_active,
      'allowed_roles', new.allowed_roles
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app', new.slug, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at', 'webhook_secret_vault_name']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_connected_app';
    v_metadata := jsonb_build_object(
      'app_slug', new.slug,
      'name', new.name,
      'is_active', new.is_active,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app', new.slug, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_connected_app';
    v_metadata := jsonb_build_object(
      'app_slug', old.slug,
      'name', old.name,
      'previous_is_active', old.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app', old.slug, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_connected_apps on public.connected_apps;

create trigger tr_audit_connected_apps
after insert or update or delete on public.connected_apps for each row
execute function public.audit_connected_apps_trigger ();

-- 2. Audit trigger for public.connected_app_keys
--    Strictly excludes key_hash from diffs/metadata and ignores last_used_at telemetry updates
create or replace function public.audit_connected_app_keys_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'create_connected_app_key';
    v_metadata := jsonb_build_object(
      'app_slug', new.app_slug,
      'label', new.label,
      'key_prefix', new.key_prefix
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app_key', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at', 'key_hash', 'last_used_at']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.revoked_at is null and new.revoked_at is not null then
      v_action := 'revoke_connected_app_key';
    else
      v_action := 'update_connected_app_key';
    end if;

    v_metadata := jsonb_build_object(
      'app_slug', new.app_slug,
      'label', new.label,
      'key_prefix', new.key_prefix,
      'revoked_at', new.revoked_at,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app_key', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'revoke_connected_app_key';
    v_metadata := jsonb_build_object(
      'app_slug', old.app_slug,
      'label', old.label,
      'key_prefix', old.key_prefix
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'connected_app_key', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_connected_app_keys on public.connected_app_keys;

create trigger tr_audit_connected_app_keys
after insert or update or delete on public.connected_app_keys for each row
execute function public.audit_connected_app_keys_trigger ();

commit;
