import { useState } from 'react';

import { ExternalLink, KeyRound, Pencil, Plus } from 'lucide-react';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import {
  Badge,
  Button,
  EmptyState,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
  MobileCard,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { ConnectedAppIcon } from '@/components/ui/ConnectedAppIcon';
import { useConnectedAppsQuery } from '@/hooks/domain/connected-apps';
import { useIsMobileViewport } from '@/hooks/utils';
import type { ConnectedApp } from '@/lib/domain/connected-apps';

import { AccessActivityTab } from './components/AccessActivityTab';
import { ConnectedAppFormDialog } from './components/ConnectedAppFormDialog';
import { ConnectedAppKeysDialog } from './components/ConnectedAppKeysDialog';
import { ReconcileMembersTab } from './components/ReconcileMembersTab';
import { SignInButtonEmbedSection } from './components/SignInButtonEmbedSection';

export function AdminConnectedAppsPage() {
  const isMobile = useIsMobileViewport();
  const appsQuery = useConnectedAppsQuery();

  const [activeTab, setActiveTab] = useState('apps');
  const [formOpen, setFormOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<ConnectedApp | null>(null);
  const [keysApp, setKeysApp] = useState<ConnectedApp | null>(null);

  const apps = appsQuery.data ?? [];

  const handleOpenCreate = () => {
    setEditingApp(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (app: ConnectedApp) => {
    setEditingApp(app);
    setFormOpen(true);
  };

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        title="Connected Apps"
        description="Manage partner apps authenticated through Welcome Hub, rotate API keys, reconcile member emails, and audit access activity."
        navLinks={<AdminBaseNavigation />}
        actions={
          <Button type="button" variant="default" onClick={handleOpenCreate}>
            <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Register App
          </Button>
        }
      />

      <AdminPageShell.Content
        isLoading={appsQuery.isLoading}
        loadingMessage="Loading connected apps…"
      >
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="apps">Apps ({apps.length})</TabsTrigger>
            <TabsTrigger value="reconcile">Reconcile &amp; Bulk Grant</TabsTrigger>
            <TabsTrigger value="activity">Activity Log</TabsTrigger>
          </TabsList>

          <TabsContent value="apps">
            {apps.length === 0 ? (
              <EmptyState
                icon={<KeyRound className="h-8 w-8" aria-hidden="true" />}
                title="No connected apps yet"
                description="Register your first connected app to generate server API keys and control member access."
                action={
                  <Button type="button" variant="default" onClick={handleOpenCreate}>
                    <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    Register App
                  </Button>
                }
              />
            ) : isMobile ? (
              <div className="space-y-3">
                {apps.map((app) => (
                  <MobileCard key={app.slug}>
                    <MobileCardHeader>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="sm" />
                        <div className="min-w-0">
                          <h3 className="font-semibold text-text truncate">{app.name}</h3>
                          <p className="font-mono text-xs text-muted">{app.slug}</p>
                        </div>
                      </div>
                      <Badge variant={app.is_active ? 'default' : 'outline'}>
                        {app.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </MobileCardHeader>
                    <MobileCardBody>
                      <MobileCardContent>
                        {app.description && (
                          <p className="text-sm text-muted mb-2">{app.description}</p>
                        )}
                        <p className="text-xs text-muted">
                          Roles:{' '}
                          {app.allowed_roles.length > 0 ? app.allowed_roles.join(', ') : 'None'}
                        </p>
                        <p className="text-xs text-muted mt-0.5">
                          Redirects: {app.redirect_urls.length} registered
                        </p>
                      </MobileCardContent>
                      <MobileCardActions>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setKeysApp(app)}
                        >
                          <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                          API Keys
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenEdit(app)}
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                          Edit
                        </Button>
                      </MobileCardActions>
                    </MobileCardBody>
                  </MobileCard>
                ))}
              </div>
            ) : (
              <ListTable>
                <ListTableHead>
                  <ListTableHeaderRow>
                    <ListTableHeaderCell>App</ListTableHeaderCell>
                    <ListTableHeaderCell>Status</ListTableHeaderCell>
                    <ListTableHeaderCell>Roles</ListTableHeaderCell>
                    <ListTableHeaderCell>Redirects</ListTableHeaderCell>
                    <ListTableHeaderCell>Webhook</ListTableHeaderCell>
                    <ListTableHeaderCell className="text-right">Actions</ListTableHeaderCell>
                  </ListTableHeaderRow>
                </ListTableHead>
                <ListTableBody>
                  {apps.map((app) => (
                    <ListTableRow key={app.slug}>
                      <ListTableCell>
                        <div className="flex items-center gap-3">
                          <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="sm" />
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-text">{app.name}</span>
                              {app.launch_url && (
                                <a
                                  href={app.launch_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-muted hover:text-primary"
                                  aria-label={`Open ${app.name}`}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              )}
                            </div>
                            <p className="font-mono text-xs text-muted">{app.slug}</p>
                          </div>
                        </div>
                      </ListTableCell>
                      <ListTableCell>
                        <Badge variant={app.is_active ? 'default' : 'outline'}>
                          {app.is_active ? 'Active' : 'Disabled'}
                        </Badge>
                      </ListTableCell>
                      <ListTableCell>
                        <div className="flex flex-wrap gap-1">
                          {app.allowed_roles.length > 0 ? (
                            app.allowed_roles.map((role) => (
                              <Badge key={role} variant="secondary">
                                {role}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </div>
                      </ListTableCell>
                      <ListTableCell className="text-xs text-muted">
                        {app.redirect_urls.length} URL(s)
                      </ListTableCell>
                      <ListTableCell>
                        <Badge variant={app.webhook_url ? 'secondary' : 'outline'}>
                          {app.webhook_url ? 'Configured' : 'None'}
                        </Badge>
                      </ListTableCell>
                      <ListTableCell className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setKeysApp(app)}
                          >
                            <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                            API Keys
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(app)}
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                            Edit
                          </Button>
                        </div>
                      </ListTableCell>
                    </ListTableRow>
                  ))}
                </ListTableBody>
              </ListTable>
            )}

            <div className="mt-6">
              <SignInButtonEmbedSection />
            </div>
          </TabsContent>

          <TabsContent value="reconcile">
            <ReconcileMembersTab apps={apps} />
          </TabsContent>

          <TabsContent value="activity">
            <AccessActivityTab apps={apps} />
          </TabsContent>
        </Tabs>

        <ConnectedAppFormDialog
          open={formOpen}
          app={editingApp}
          onClose={() => setFormOpen(false)}
        />
        <ConnectedAppKeysDialog
          open={Boolean(keysApp)}
          app={keysApp}
          onClose={() => setKeysApp(null)}
        />
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
