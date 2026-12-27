begin;

-- 1. Audit trigger for public.event_fields
create or replace function public.audit_event_fields_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_event_field';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'is_required', new.is_required,
      'is_active', new.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'event_field', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_event_field';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'event_field', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_event_field';
    v_metadata := jsonb_build_object(
      'event_id', old.event_id,
      'field_key', old.field_key,
      'label', old.label,
      'field_type', old.field_type
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'event_field', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_event_fields on public.event_fields;

create trigger tr_audit_event_fields
after insert or update or delete on public.event_fields for each row
execute function public.audit_event_fields_trigger ();

-- 2. Audit trigger for public.form_fields
create or replace function public.audit_form_fields_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_form_field';
    v_metadata := jsonb_build_object(
      'form_id', new.form_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'is_required', new.is_required,
      'is_active', new.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'form_field', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_form_field';
    v_metadata := jsonb_build_object(
      'form_id', new.form_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'form_field', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_form_field';
    v_metadata := jsonb_build_object(
      'form_id', old.form_id,
      'field_key', old.field_key,
      'label', old.label,
      'field_type', old.field_type
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'form_field', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_form_fields on public.form_fields;

create trigger tr_audit_form_fields
after insert or update or delete on public.form_fields for each row
execute function public.audit_form_fields_trigger ();

-- 3. Audit trigger for public.attendance_fields
create or replace function public.audit_attendance_fields_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_attendance_field';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'is_required', new.is_required,
      'is_active', new.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'attendance_field', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_attendance_field';
    v_metadata := jsonb_build_object(
      'event_id', new.event_id,
      'field_key', new.field_key,
      'label', new.label,
      'field_type', new.field_type,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'attendance_field', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_attendance_field';
    v_metadata := jsonb_build_object(
      'event_id', old.event_id,
      'field_key', old.field_key,
      'label', old.label,
      'field_type', old.field_type
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'attendance_field', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_attendance_fields on public.attendance_fields;

create trigger tr_audit_attendance_fields
after insert or update or delete on public.attendance_fields for each row
execute function public.audit_attendance_fields_trigger ();

-- 4. Audit trigger for public.service_layouts
create or replace function public.audit_service_layouts_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_service_layout';
    v_metadata := jsonb_build_object(
      'description', new.description,
      'is_active', new.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_layout', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(to_jsonb(old), to_jsonb(new));
    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    v_action := 'update_service_layout';
    v_metadata := jsonb_build_object(
      'description', new.description,
      'is_active', new.is_active,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_layout', new.id::text, v_metadata);

  elsif TG_OP = 'DELETE' then
    v_action := 'delete_service_layout';
    v_metadata := jsonb_build_object(
      'description', old.description,
      'previous_is_active', old.is_active
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'service_layout', old.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_service_layouts on public.service_layouts;

create trigger tr_audit_service_layouts
after insert or update or delete on public.service_layouts for each row
execute function public.audit_service_layouts_trigger ();

commit;
