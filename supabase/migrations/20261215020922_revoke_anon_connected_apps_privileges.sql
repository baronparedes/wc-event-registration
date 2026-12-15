begin;

revoke all on table public.connected_apps
from
  public,
  anon;

revoke all on table public.connected_apps_public_view
from
  public,
  anon;

revoke all on table public.connected_app_keys
from
  public,
  anon;

revoke all on table public.app_access_grants
from
  public,
  anon;

revoke all on table public.app_auth_codes
from
  public,
  anon;

revoke all on table public.app_user_links
from
  public,
  anon;

revoke all on table public.app_access_events
from
  public,
  anon;

commit;
