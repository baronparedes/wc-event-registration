begin;

-- 1. Allow 'signed_in_members' as a valid form audience
alter table public.forms
drop constraint if exists forms_audience_allowed;

alter table public.forms
add constraint forms_audience_allowed check (
  audience in (
    'members',
    'signed_in_members',
    'public',
    'members_and_public'
  )
);

-- 2. Helper to check whether the current caller is a verified (non-kiosk) signed-in member
create or replace function public.is_verified_member () returns boolean language sql stable security definer
set
  search_path = public as $$
  select
    auth.uid () is not null
    and nullif(trim(coalesce(auth.jwt () ->> 'email', '')), '') is not null
    and not exists (
      select
        1
      from
        public.admins a
      where
        a.auth_user_id = auth.uid ()
        and a.role = 'kiosk'
    )
    and exists (
      select
        1
      from
        public.users u
      where
        u.email is not null
        and lower(u.email) = lower(auth.jwt () ->> 'email')
        and u.member_id is not null
        and length(trim(u.member_id)) > 0
    );
$$;

revoke
execute on function public.is_verified_member ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.is_verified_member () to authenticated,
service_role;

-- 3. Tighten published forms & form_fields RLS so signed_in_members forms require a verified member
drop policy if exists "authenticated can read published forms" on public.forms;

create policy "authenticated can read published forms" on public.forms for
select
  to authenticated using (
    status = 'published'
    and (
      audience <> 'signed_in_members'
      or public.is_verified_member ()
    )
  );

drop policy if exists "authenticated can read fields of published forms" on public.form_fields;

create policy "authenticated can read fields of published forms" on public.form_fields for
select
  to authenticated using (
    is_active = true
    and exists (
      select
        1
      from
        public.forms f
      where
        f.id = form_id
        and f.status = 'published'
        and (
          f.audience <> 'signed_in_members'
          or public.is_verified_member ()
        )
    )
  );

-- 4. Tighten published events & event_fields RLS so signed_in_members events require a verified member
drop policy if exists "authenticated can read published events" on public.events;

create policy "authenticated can read published events" on public.events for
select
  to authenticated using (
    status = 'published'
    and (
      coalesce(metadata ->> 'public_registration_access', '') <> 'signed_in_members'
      or public.is_verified_member ()
    )
  );

drop policy if exists "authenticated can read fields of published events" on public.event_fields;

create policy "authenticated can read fields of published events" on public.event_fields for
select
  to authenticated using (
    exists (
      select
        1
      from
        public.events e
      where
        e.id = event_id
        and e.status = 'published'
        and (
          coalesce(e.metadata ->> 'public_registration_access', '') <> 'signed_in_members'
          or public.is_verified_member ()
        )
    )
  );

commit;
