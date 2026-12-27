begin;

-- 1. Audit trigger for public.app_settings (system & recruitment settings)
create or replace function public.audit_app_settings_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_app_setting';
    v_metadata := jsonb_build_object(
      'setting_key', new.key,
      'is_public', new.is_public,
      'value', new.value
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'app_settings', new.key, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.deleted_at is null and new.deleted_at is not null then
      v_action := 'delete_app_setting';
    else
      v_action := 'update_app_setting';
    end if;

    v_metadata := jsonb_build_object(
      'setting_key', new.key,
      'is_public', new.is_public,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'app_settings', new.key, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_app_setting';
    v_metadata := jsonb_build_object(
      'setting_key', old.key,
      'previous_value', old.value
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'app_settings', old.key, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_app_settings on public.app_settings;

create trigger tr_audit_app_settings
after insert or update or delete on public.app_settings for each row
execute function public.audit_app_settings_trigger ();

-- 2. Audit trigger for public.email_templates
create or replace function public.audit_email_templates_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_email_template';
    v_metadata := jsonb_build_object(
      'slug', new.slug,
      'name', new.name,
      'resend_template_id', new.resend_template_id
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'email_template', new.slug, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_email_template';
    v_metadata := jsonb_build_object(
      'slug', new.slug,
      'name', new.name,
      'resend_template_id', new.resend_template_id,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'email_template', new.slug, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_email_template';
    v_metadata := jsonb_build_object(
      'slug', old.slug,
      'name', old.name,
      'previous_resend_template_id', old.resend_template_id
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'email_template', old.slug, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_email_templates on public.email_templates;

create trigger tr_audit_email_templates
after insert or update or delete on public.email_templates for each row
execute function public.audit_email_templates_trigger ();

-- 3. Audit trigger for public.attendance_settings
create or replace function public.audit_attendance_settings_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_attendance_settings';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'attendance_enabled', new.attendance_enabled,
      'enforce_check_in_event_window', new.enforce_check_in_event_window,
      'timeslot_enabled', new.timeslot_enabled
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'attendance_settings', new.event_id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_attendance_settings';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'attendance_enabled', new.attendance_enabled,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'attendance_settings', new.event_id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_attendance_settings on public.attendance_settings;

create trigger tr_audit_attendance_settings
after insert or update on public.attendance_settings for each row
execute function public.audit_attendance_settings_trigger ();

-- 4. Audit trigger for public.service_exception_dates
create or replace function public.audit_service_exception_dates_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_service_exception_date';
    v_metadata := jsonb_build_object(
      'exception_date', new.exception_date,
      'reason', new.reason
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_exception_date', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_service_exception_date';
    v_metadata := jsonb_build_object(
      'exception_date', new.exception_date,
      'reason', new.reason,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_exception_date', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_service_exception_date';
    v_metadata := jsonb_build_object(
      'exception_date', old.exception_date,
      'reason', old.reason
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_exception_date', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_service_exception_dates on public.service_exception_dates;

create trigger tr_audit_service_exception_dates
after insert or update or delete on public.service_exception_dates for each row
execute function public.audit_service_exception_dates_trigger ();

commit;
