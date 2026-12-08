begin;

-- Allow all roles with canReadAdminMemberData (e.g. super_admin, admin, slod, imt, vmt)
-- to view service_excuse_requests so the Members Excuses & Leaves dashboard aligns with route RBAC.
drop policy if exists "users and admins can view excuse requests" on public.service_excuse_requests;

create policy "users and admins can view excuse requests" on public.service_excuse_requests for
select
  to authenticated using (
    public.is_admin_viewer ()
    or public.is_admin_member_viewer ()
    or user_id = auth.uid ()
    or exists (
      select
        1
      from
        public.users u
      where
        u.id = service_excuse_requests.user_id
        and u.email is not null
        and lower(u.email) = lower(auth.jwt () ->> 'email')
    )
  );

commit;
