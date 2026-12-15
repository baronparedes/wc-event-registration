import { ExternalLink } from 'lucide-react';

import { ConnectedAppIcon } from '@/components/ui/ConnectedAppIcon';
import { type MyConnectedApp, buildConnectedAppLaunchUrl } from '@/lib/domain/connected-apps';

interface ConnectedAppsHubSectionProps {
  apps: MyConnectedApp[];
}

export function ConnectedAppsHubSection({ apps }: ConnectedAppsHubSectionProps) {
  const launchableApps = apps.filter((app) => Boolean(app.launch_url));

  if (launchableApps.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold text-text sm:text-xl">Apps</h2>
        <span className="text-xs font-medium text-muted">
          {launchableApps.length} {launchableApps.length === 1 ? 'app' : 'apps'}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {launchableApps.map((app) => (
          <a
            key={app.slug}
            href={buildConnectedAppLaunchUrl(app.launch_url) ?? app.launch_url ?? '#'}
            target="_blank"
            rel="noreferrer"
            className="group flex items-start gap-3.5 rounded-xl border border-border bg-surface p-4 shadow-sm transition hover:border-primary/50 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="md" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-text truncate group-hover:text-primary transition-colors">
                  {app.name}
                </h3>
                <ExternalLink
                  className="h-4 w-4 shrink-0 text-muted group-hover:text-primary transition-colors"
                  aria-hidden="true"
                />
              </div>
              {app.description && (
                <p className="text-xs text-muted line-clamp-2">{app.description}</p>
              )}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
