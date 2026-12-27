begin;

-- 1. Pin search_path = public on core audit helpers
create or replace function public.prevent_audit_log_modification () returns trigger language plpgsql
set
  search_path = public as $$
begin
  raise exception 'Audit logs are immutable and cannot be updated or deleted.' using errcode = '20000';
end;
$$;

create or replace function public.get_current_admin_id () returns uuid language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_header_admin_id text;
begin
  -- 1. Try resolving via auth.uid() (standard user session)
  select id into v_admin_id from public.admins where auth_user_id = auth.uid();
  if v_admin_id is not null then
    return v_admin_id;
  end if;

  -- 2. Try resolving via x-admin-id header for trusted service_role calls (e.g. Edge Functions)
  if current_user = 'service_role' then
    begin
      v_header_admin_id := current_setting('request.headers', true)::jsonb ->> 'x-admin-id';
      if v_header_admin_id is not null and v_header_admin_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        select id into v_admin_id
        from public.admins
        where id = v_header_admin_id::uuid or auth_user_id = v_header_admin_id::uuid
        limit 1;

        if v_admin_id is not null then
          return v_admin_id;
        end if;
      end if;
    exception when others then
      null;
    end;
  end if;

  return null;
end;
$$;

-- 2. Harden events audit trigger (pin search_path, skip empty diffs, handle DELETE)
create or replace function public.audit_events_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb := '{}'::jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'create_event';
    v_metadata := jsonb_build_object('slug', new.slug, 'title', new.title, 'status', new.status);

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (coalesce(new.created_by_admin_id, v_admin_id), v_action, 'event', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.status is distinct from new.status then
      if new.status = 'published' then
        v_action := 'publish_event';
      elsif new.status = 'archived' then
        v_action := 'archive_event';
      else
        v_action := 'update_event';
      end if;
      v_metadata := jsonb_build_object(
        'title', new.title,
        'slug', new.slug,
        'previous_status', old.status,
        'next_status', new.status,
        'changed_fields', v_changed_fields
      );
    else
      v_action := 'update_event';
      v_metadata := jsonb_build_object(
        'title', new.title,
        'slug', new.slug,
        'changed_fields', v_changed_fields
      );
    end if;

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'event', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_event';
    v_metadata := jsonb_build_object(
      'title', old.title,
      'slug', old.slug,
      'previous_status', old.status
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'event', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_events on public.events;

create trigger tr_audit_events
after insert or update or delete on public.events for each row
execute function public.audit_events_trigger ();

-- 3. Harden forms audit trigger (pin search_path, skip empty diffs, publish_form/archive_form, handle DELETE)
create or replace function public.audit_forms_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb := '{}'::jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'create_form';
    v_metadata := jsonb_build_object('slug', new.slug, 'title', new.title, 'status', new.status);

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (coalesce(new.created_by_admin_id, v_admin_id), v_action, 'form', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.status is distinct from new.status then
      if new.status = 'published' then
        v_action := 'publish_form';
      elsif new.status = 'archived' then
        v_action := 'archive_form';
      else
        v_action := 'update_form';
      end if;
      v_metadata := jsonb_build_object(
        'title', new.title,
        'slug', new.slug,
        'previous_status', old.status,
        'next_status', new.status,
        'changed_fields', v_changed_fields
      );
    else
      v_action := 'update_form';
      v_metadata := jsonb_build_object(
        'title', new.title,
        'slug', new.slug,
        'changed_fields', v_changed_fields
      );
    end if;

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'form', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_form';
    v_metadata := jsonb_build_object(
      'title', old.title,
      'slug', old.slug,
      'previous_status', old.status
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'form', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_forms on public.forms;

create trigger tr_audit_forms
after insert or update or delete on public.forms for each row
execute function public.audit_forms_trigger ();

-- 4. Harden members audit trigger (pin search_path, skip empty diffs)
create or replace function public.audit_members_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb := '{}'::jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'create_member';
    v_metadata := jsonb_build_object(
      'member_id', new.member_id,
      'full_name', new.full_name,
      'email', new.email,
      'role', new.role,
      'category', new.category
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'member', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.is_active is distinct from new.is_active then
      if new.is_active = false then
        v_action := 'soft_delete_member';
      else
        v_action := 'restore_member';
      end if;
      v_metadata := jsonb_build_object(
        'member_id', new.member_id,
        'full_name', new.full_name,
        'previous_is_active', old.is_active,
        'next_is_active', new.is_active,
        'changed_fields', v_changed_fields
      );
    else
      v_action := 'update_member';
      v_metadata := jsonb_build_object(
        'member_id', new.member_id,
        'full_name', new.full_name,
        'changed_fields', v_changed_fields
      );
    end if;

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'member', new.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_members on public.users;

create trigger tr_audit_members
after insert or update on public.users for each row
execute function public.audit_members_trigger ();

-- 5. Harden admins audit trigger (pin search_path, skip empty diffs)
create or replace function public.audit_admins_trigger () returns trigger language plpgsql security definer
set
  search_path = public as $$
declare
  v_admin_id uuid;
  v_action text;
  v_metadata jsonb := '{}'::jsonb;
  v_changed_fields jsonb;
begin
  v_admin_id := public.get_current_admin_id();

  if TG_OP = 'INSERT' then
    v_action := 'assign_admin_role';
    v_metadata := jsonb_build_object(
      'auth_user_id', new.auth_user_id,
      'role', new.role
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'admin_role', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_admin_role';
    v_metadata := jsonb_build_object(
      'auth_user_id', new.auth_user_id,
      'role', new.role,
      'previous_role', old.role,
      'next_role', new.role,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'admin_role', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'revoke_admin_role';
    v_metadata := jsonb_build_object(
      'auth_user_id', old.auth_user_id,
      'revoked_role', old.role
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'admin_role', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_admins on public.admins;

create trigger tr_audit_admins
after insert or update or delete on public.admins for each row
execute function public.audit_admins_trigger ();

commit;
