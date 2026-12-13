import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import {
  NotificationBell,
  PWAInstallPromptBanner,
  PullToRefreshIndicator,
  PushNotificationPromptBanner,
} from '@/components/ui';
import { ROUTE_PATHS, TOAST_MESSAGES, isMinimizedAppShellRoute } from '@/config/constants';
import { useAdminAuthQuery, useAdminLogoutMutation } from '@/hooks/domain/auth';
import { useCurrentProfileQuery } from '@/hooks/domain/members';
import {
  isStandaloneMode,
  useIsMobileViewport,
  useOnlineStatus,
  usePullToRefresh,
} from '@/hooks/utils';

import { AppDrawerNavigation } from './AppDrawerNavigation';
import { AppFooter } from './AppFooter';
import { AppShellHeader } from './AppShellHeader';
import { UserIdentity } from './UserIdentity';

function getCurrentUserLabel(email?: string | null, phone?: string | null, userId?: string) {
  return email ?? phone ?? userId ?? null;
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: adminAuth } = useAdminAuthQuery();
  const { data: currentProfile } = useCurrentProfileQuery();
  const logoutMutation = useAdminLogoutMutation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isStandalone] = useState<boolean>(() => isStandaloneMode());
  const isMobileViewport = useIsMobileViewport();
  const isOnline = useOnlineStatus();
  const isMinimizedShell = isMinimizedAppShellRoute(location.pathname);

  const pullToRefresh = usePullToRefresh({
    enabled: isStandalone && isMobileViewport && isOnline && !drawerOpen,
    onRefresh: () => queryClient.refetchQueries({ type: 'active' }),
  });
  const currentUserLabel = getCurrentUserLabel(
    adminAuth?.session?.user?.email,
    adminAuth?.session?.user?.phone,
    adminAuth?.session?.user?.id,
  );
  const hasSession = Boolean(adminAuth?.session);

  const displayName = currentProfile?.full_name ?? currentUserLabel;
  const avatarObjectKey = currentProfile?.avatar_object_key;
  const roleLabel = adminAuth?.adminRole ? `(${adminAuth.adminRole})` : '';

  async function handleLogout() {
    try {
      await logoutMutation.mutateAsync();
      toast.success(TOAST_MESSAGES.adminSignOutSuccess);
      navigate(ROUTE_PATHS.home);
    } catch (error) {
      const message = error instanceof Error ? error.message : TOAST_MESSAGES.adminSignOutFailure;
      toast.error(message);
    }
  }

  const userBadge = hasSession && displayName && (
    <div className="flex items-center gap-2">
      <UserIdentity
        displayName={displayName}
        avatarObjectKey={avatarObjectKey}
        roleLabel={roleLabel}
        hasProfileAccess={Boolean(currentProfile)}
        contentClassName="hidden sm:block max-w-[10rem] md:max-w-[15rem]"
        disableLink={isMinimizedShell}
      />
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-text">
      <AppShellHeader
        isMinimizedShell={isMinimizedShell}
        userBadge={userBadge}
        actions={hasSession ? <NotificationBell compact={isMinimizedShell} /> : undefined}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      <PullToRefreshIndicator
        pullDistance={pullToRefresh.pullDistance}
        progress={pullToRefresh.progress}
        isPulling={pullToRefresh.isPulling}
        isThresholdReached={pullToRefresh.isThresholdReached}
        isRefreshing={pullToRefresh.isRefreshing}
        isMinimizedShell={isMinimizedShell}
      />

      <AppDrawerNavigation
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        isAuthenticated={adminAuth?.isAuthenticated ?? false}
        hasSession={hasSession}
        adminRole={adminAuth?.adminRole ?? null}
        permissions={adminAuth?.permissions}
        currentUserLabel={currentUserLabel}
        onLogout={handleLogout}
      />

      <main className="relative mx-auto w-full max-w-7xl flex-1 animate-fadeIn px-4 sm:px-4 md:px-6 py-4 print:p-0">
        <Outlet />
      </main>

      <PWAInstallPromptBanner />
      <PushNotificationPromptBanner />
      <AppFooter />
    </div>
  );
}
