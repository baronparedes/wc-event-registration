import { AppWindow, ExternalLink } from 'lucide-react';

import { Badge, Button, EmptyState } from '@/components/ui';
import { ConnectedAppIcon } from '@/components/ui/ConnectedAppIcon';
import { useMyConnectedAppsQuery } from '@/hooks/domain/connected-apps';
import { buildConnectedAppLaunchUrl } from '@/lib/domain/connected-apps';
import { formatDateOnly } from '@/lib/infrastructure';

export function ConnectedAppsTab() {
  const appsQuery = useMyConnectedAppsQuery();
  const apps = appsQuery.data ?? [];

  if (appsQuery.isLoading) {
    return <p className="py-8 text-center text-sm text-muted">Loading your connected apps…</p>;
  }

  if (apps.length === 0) {
    return (
      <EmptyState
        icon={<AppWindow className="h-8 w-8" aria-hidden="true" />}
        title="No connected apps enabled"
        description="When an administrator enables access to connected apps, they will appear here for quick launch."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {apps.map((app) => (
        <div
          key={app.slug}
          className="rounded-2xl border border-border bg-surface p-5 shadow-sm flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="md" />
                <div className="min-w-0">
                  <h3 className="font-semibold text-text truncate">{app.name}</h3>
                  {app.expires_at && (
                    <p className="text-xs text-muted">
                      Access valid until {formatDateOnly(app.expires_at)}
                    </p>
                  )}
                </div>
              </div>
              <Badge variant="default">Enabled</Badge>
            </div>

            {app.description && <p className="text-sm text-muted">{app.description}</p>}

            {app.roles.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {app.roles.map((role) => (
                  <Badge key={role} variant="secondary">
                    {role}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {app.launch_url && (
            <div className="pt-2 border-t border-border">
              <Button type="button" variant="outline" size="sm" asChild className="w-full">
                <a
                  href={buildConnectedAppLaunchUrl(app.launch_url) ?? app.launch_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open {app.name}
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" aria-hidden="true" />
                </a>
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
