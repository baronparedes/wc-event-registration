import { type ComponentType } from 'react';

import { ExternalLink, FileText, LogOut, Monitor, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';

import { ROUTE_PATHS } from '@/config/constants';
import { useMyConnectedAppsQuery } from '@/hooks/domain/connected-apps';
import { type ThemePreference, useTheme } from '@/hooks/utils';
import type { AdminPermissionKey, AdminRole } from '@/lib/domain/auth';
import { buildConnectedAppLaunchUrl } from '@/lib/domain/connected-apps';

import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ButtonGroup, type ButtonGroupOption } from '../ui/ButtonGroup';
import { ConnectedAppIcon } from '../ui/ConnectedAppIcon';
import { UserIdentity } from './UserIdentity';
import { useAppDrawerNavigation } from './hooks/useAppDrawerNavigation';

type AppDrawerNavigationProps = {
  isOpen: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  hasSession?: boolean;
  adminRole?: AdminRole | null;
  permissions?: readonly AdminPermissionKey[];
  currentUserLabel?: string | null;
  onLogout: () => Promise<void>;
};

const linkClassName =
  'flex min-h-[48px] items-center gap-3.5 rounded-xl border-2 border-transparent px-4 py-3 text-base font-semibold text-text transition hover:bg-primary/10 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:bg-primary/15';
const activeLinkClassName = 'border-primary bg-primary/20 font-bold text-text shadow-sm';

function SectionHeading({ label }: { label: string }) {
  return <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wider text-muted">{label}</p>;
}

function DrawerNavLink({
  to,
  label,
  icon: Icon,
  badgeCount,
  onClose,
}: {
  to: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badgeCount?: number;
  onClose: () => void;
}) {
  return (
    <NavLink
      to={to}
      onClick={onClose}
      className={({ isActive }) => `${linkClassName} ${isActive ? activeLinkClassName : ''}`.trim()}
    >
      {Icon && <Icon className="h-5 w-5 shrink-0 opacity-80" aria-hidden="true" />}
      <span className="flex-1 truncate">{label}</span>
      {typeof badgeCount === 'number' && badgeCount > 0 && (
        <Badge
          variant="accent"
          className="ml-auto shrink-0 px-2 py-0.5 text-xs font-bold leading-none"
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </Badge>
      )}
    </NavLink>
  );
}

const THEME_OPTIONS: ButtonGroupOption<ThemePreference>[] = [
  { value: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
  {
    value: 'system',
    label: 'System',
    icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

export function AppDrawerNavigation({
  isOpen,
  onClose,
  isAuthenticated,
  hasSession = isAuthenticated,
  adminRole = null,
  permissions,
  currentUserLabel = null,
  onLogout,
}: AppDrawerNavigationProps) {
  const { theme, setTheme } = useTheme();

  const {
    mainNavItems,
    adminNavItems,
    eventWorkspaceNavItems,
    attendanceNavItems,
    formWorkspaceNavItems,
    memberWorkspaceNavItems,
    eventId,
    selectedEvent,
    formId,
    selectedForm,
    memberId,
    selectedMember,
    hasProfileAccess,
    displayName,
    avatarObjectKey,
    roleLabel,
  } = useAppDrawerNavigation({
    isAuthenticated,
    hasSession,
    adminRole,
    permissions,
    currentUserLabel,
  });

  const connectedAppsQuery = useMyConnectedAppsQuery(Boolean(hasSession || isAuthenticated));
  const launchableConnectedApps = (connectedAppsQuery.data ?? []).filter((app) =>
    Boolean(app.launch_url),
  );

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation drawer overlay"
          title="Close navigation drawer overlay"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed right-0 top-0 z-50 h-full w-full max-w-sm border-l border-border bg-surface shadow-xl transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-label="App navigation drawer"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-heading text-xl font-semibold text-text">Navigation</h2>
            <button
              type="button"
              aria-label="Close navigation drawer"
              title="Close navigation drawer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2.5 text-muted transition hover:bg-primary/10 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onClick={onClose}
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5">
            <div className="space-y-2">
              {mainNavItems.map((item) => (
                <DrawerNavLink
                  key={item.to}
                  to={item.to}
                  label={item.label}
                  icon={item.icon}
                  badgeCount={item.badgeCount}
                  onClose={onClose}
                />
              ))}
            </div>

            {(hasSession || isAuthenticated) && launchableConnectedApps.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Connected Apps" />
                {launchableConnectedApps.map((app) => (
                  <a
                    key={app.slug}
                    href={buildConnectedAppLaunchUrl(app.launch_url) ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    onClick={onClose}
                    className={linkClassName}
                  >
                    <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="sm" />
                    <span className="flex-1 truncate">{app.name}</span>
                    <ExternalLink className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}

            {isAuthenticated && adminNavItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Admin" />
                {adminNavItems.map((item) => (
                  <DrawerNavLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    badgeCount={item.badgeCount}
                    onClose={onClose}
                  />
                ))}
              </div>
            )}

            {eventId && eventWorkspaceNavItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Event Workspace" />
                <p className="px-1 font-heading text-lg font-semibold leading-tight text-text">
                  {selectedEvent?.title ?? eventId}
                </p>
                {eventWorkspaceNavItems.map((item) => (
                  <DrawerNavLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    onClose={onClose}
                  />
                ))}
              </div>
            )}

            {eventId && attendanceNavItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Attendance" />
                {attendanceNavItems.map((item) => (
                  <DrawerNavLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    onClose={onClose}
                  />
                ))}
              </div>
            )}

            {formId && formWorkspaceNavItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Form Workspace" />
                <p className="px-1 font-heading text-lg font-semibold leading-tight text-text">
                  {selectedForm?.title ?? formId}
                </p>
                {formWorkspaceNavItems.map((item) => (
                  <DrawerNavLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    onClose={onClose}
                  />
                ))}
              </div>
            )}

            {memberId && memberWorkspaceNavItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeading label="Member Workspace" />
                <p className="px-1 font-heading text-lg font-semibold leading-tight text-text">
                  {selectedMember?.full_name ?? memberId}
                </p>
                {memberWorkspaceNavItems.map((item) => (
                  <DrawerNavLink
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    onClose={onClose}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border px-4 py-3">
            <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">
              Appearance
            </p>
            <ButtonGroup
              value={theme}
              onChange={setTheme}
              options={THEME_OPTIONS}
              size="sm"
              fullWidth
              ariaLabel="Theme preference"
            />
          </div>

          {hasSession && (
            <div className="border-t border-border p-4">
              <div className="mb-3 flex items-center justify-center gap-3 border-b border-border pb-3 text-[11px] text-muted">
                <NavLink
                  to={ROUTE_PATHS.privacy}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 transition hover:text-text hover:underline hover:underline-offset-2"
                >
                  <ShieldCheck className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>Privacy Policy</span>
                </NavLink>
                <span aria-hidden="true" className="text-border">
                  •
                </span>
                <NavLink
                  to={ROUTE_PATHS.terms}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 transition hover:text-text hover:underline hover:underline-offset-2"
                >
                  <FileText className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>Terms of Service</span>
                </NavLink>
              </div>

              {displayName && (
                <div className="mb-3">
                  <UserIdentity
                    displayName={displayName}
                    avatarObjectKey={avatarObjectKey}
                    roleLabel={roleLabel}
                    hasProfileAccess={hasProfileAccess}
                    variant="drawer"
                    onProfileClick={onClose}
                  />
                </div>
              )}
              <Button
                type="button"
                variant="primaryOutline"
                size="sm"
                className="w-full gap-2"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Sign Out</span>
              </Button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
