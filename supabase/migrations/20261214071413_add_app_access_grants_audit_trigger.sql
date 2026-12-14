begin;

create or replace function public.audit_app_access_grants_trigger () returns trigger language plpgsql security definer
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
    v_action := case when new.enabled then 'grant_app_access' else 'update_app_access' end;
    v_metadata := jsonb_build_object(
      'app_slug', new.app_slug,
      'enabled', new.enabled,
      'roles', new.roles,
      'expires_at', new.expires_at
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'member', new.user_id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at', 'expiry_notified_at']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.enabled = false and new.enabled = true then
      v_action := 'grant_app_access';
    elsif old.enabled = true and new.enabled = false then
      v_action := 'revoke_app_access';
    else
      v_action := 'update_app_access';
    end if;

    v_metadata := jsonb_build_object(
      'app_slug', new.app_slug,
      'enabled', new.enabled,
      'roles', new.roles,
      'expires_at', new.expires_at,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'member', new.user_id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'revoke_app_access';
    v_metadata := jsonb_build_object(
      'app_slug', old.app_slug,
      'enabled', false,
      'previous_enabled', old.enabled,
      'previous_roles', old.roles,
      'previous_expires_at', old.expires_at
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'member', old.user_id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_app_access_grants on public.app_access_grants;

create trigger tr_audit_app_access_grants
after insert or update or delete on public.app_access_grants for each row
execute function public.audit_app_access_grants_trigger ();

commit;
