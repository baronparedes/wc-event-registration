begin;

-- Audit trigger for public.recruitment_applications
-- Captures immutable field diffs (profile edits, DGroup leader changes, commitments, status transitions)
-- while strictly excluding access_token from diffs.
create or replace function public.audit_recruitment_applications_trigger () returns trigger language plpgsql security definer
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
    v_action := 'create_recruitment_applicant';
    v_metadata := jsonb_build_object(
      'applicant_name', new.full_name,
      'email', new.email,
      'desired_role', new.desired_role,
      'application_type', new.application_type,
      'status', new.status,
      'current_step', new.current_step
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'recruitment_application', new.id::text, v_metadata);

  elsif TG_OP = 'UPDATE' then
    v_changed_fields := public.jsonb_diff(
      to_jsonb(old),
      to_jsonb(new),
      array['updated_at', 'access_token']
    );

    if v_changed_fields = '{}'::jsonb then
      return null;
    end if;

    if old.status is distinct from new.status then
      if new.status = 'archived' then
        v_action := 'archive_recruitment_applicant';
      elsif old.status = 'archived' and new.status != 'archived' then
        v_action := 'restore_recruitment_applicant';
      elsif new.status = 'deployed' then
        v_action := 'deploy_recruitment_applicant';
      else
        v_action := 'update_recruitment_applicant';
      end if;
    else
      v_action := 'update_recruitment_applicant';
    end if;

    v_metadata := jsonb_build_object(
      'applicant_name', new.full_name,
      'email', new.email,
      'status', new.status,
      'current_step', new.current_step,
      'changed_fields', v_changed_fields
    );

    insert into public.admin_audit_logs (admin_id, action, resource_type, resource_id, metadata)
    values (v_admin_id, v_action, 'recruitment_application', new.id::text, v_metadata);
  end if;

  return null;
end;
$$;

drop trigger if exists tr_audit_recruitment_applications on public.recruitment_applications;

create trigger tr_audit_recruitment_applications
after insert or update on public.recruitment_applications for each row
execute function public.audit_recruitment_applications_trigger ();

commit;
