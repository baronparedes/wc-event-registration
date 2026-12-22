begin;

create table if not exists public.admin_roles (
  key text primary key,
  label text not null,
  description text not null default '',
  is_system boolean not null default false,
  is_assignable boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_roles_key_format check (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  constraint admin_roles_label_length check (char_length(trim(label)) between 1 and 80)
);

alter table public.admin_roles enable row level security;

drop policy if exists "admins can read admin roles" on public.admin_roles;

create policy "admins can read admin roles" on public.admin_roles for
select
  to authenticated using (
    exists (
      select
        1
      from
        public.admins a
      where
        a.auth_user_id = auth.uid ()
    )
  );

drop policy if exists "service_role can manage admin roles" on public.admin_roles;

create policy "service_role can manage admin roles" on public.admin_roles for all to service_role using (true)
with
  check (true);

grant
select
  on public.admin_roles to authenticated;

grant all on public.admin_roles to service_role;

insert into
  public.admin_roles (key, label, description, is_system, is_assignable)
values
  (
    'super_admin',
    'Super Admin',
    'Full administrative access plus RBAC role and user assignment management. Protected from modification.',
    true,
    false
  ),
  (
    'admin',
    'Admin',
    'Full read and write access across events, forms, members, services, approvals, recruitment, and settings.',
    true,
    true
  ),
  (
    'slod',
    'SLOD',
    'Service Leader of the Day. Read access to admin views plus saved views, CSV exports, services, and recruitment.',
    true,
    true
  ),
  (
    'vmt',
    'VMT',
    'Volunteer Management Team. Recruitment pipeline reviewer with member directory, dashboard, and connected app access.',
    true,
    true
  ),
  (
    'imt',
    'IMT',
    'Information Management Team. Read-only access to the member directory and dashboards.',
    true,
    true
  ),
  (
    'kiosk',
    'Kiosk',
    'Dedicated check-in and walk-in registration operator for event attendance and recruitment intake.',
    true,
    true
  )
on conflict (key) do nothing;

alter table public.admin_role_permissions
drop constraint if exists admin_role_permissions_permission_check;

alter table public.admin_role_permissions
add constraint admin_role_permissions_permission_check check (
  permission in (
    'canWriteAdminData',
    'canReadAdminData',
    'canReadAdminMemberData',
    'canManageAttendanceSavedViews',
    'canExportAdminReports',
    'canAccessAttendanceCheckIn',
    'canViewMemberHistory',
    'canManageAdminRoles',
    'canReadDashboard',
    'canManageServices',
    'canManageAppAccess',
    'canReviewRecruitment',
    'canDeployRecruitment',
    'canSubmitRecruitmentApplication'
  )
);

insert into
  public.admin_role_permissions (role, permission)
values
  -- canReviewRecruitment
  ('super_admin', 'canReviewRecruitment'),
  ('admin', 'canReviewRecruitment'),
  ('slod', 'canReviewRecruitment'),
  ('vmt', 'canReviewRecruitment'),
  -- canDeployRecruitment
  ('super_admin', 'canDeployRecruitment'),
  ('admin', 'canDeployRecruitment'),
  ('slod', 'canDeployRecruitment'),
  -- canSubmitRecruitmentApplication
  ('super_admin', 'canSubmitRecruitmentApplication'),
  ('admin', 'canSubmitRecruitmentApplication'),
  ('kiosk', 'canSubmitRecruitmentApplication'),
  ('vmt', 'canSubmitRecruitmentApplication')
on conflict (role, permission) do nothing;

alter table public.admins
drop constraint if exists admins_role_allowed;

alter table public.admins
drop constraint if exists admins_role_fkey;

alter table public.admins
add constraint admins_role_fkey foreign key (role) references public.admin_roles (key) on delete restrict;

alter table public.admin_role_permissions
drop constraint if exists admin_role_permissions_role_check;

alter table public.admin_role_permissions
drop constraint if exists admin_role_permissions_role_fkey;

alter table public.admin_role_permissions
add constraint admin_role_permissions_role_fkey foreign key (role) references public.admin_roles (key) on delete cascade;

drop policy if exists "super_admins can insert admins" on public.admins;

create policy "super_admins can insert admins" on public.admins for insert to authenticated
with
  check (
    public.is_super_admin ()
    and exists (
      select
        1
      from
        public.admin_roles r
      where
        r.key = role
        and r.is_assignable = true
    )
  );

drop policy if exists "super_admins can update admins" on public.admins;

create policy "super_admins can update admins" on public.admins
for update
  to authenticated using (
    public.is_super_admin ()
    and role != 'super_admin'
  )
with
  check (
    public.is_super_admin ()
    and exists (
      select
        1
      from
        public.admin_roles r
      where
        r.key = role
        and r.is_assignable = true
    )
  );

commit;
