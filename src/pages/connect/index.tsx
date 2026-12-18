import { useEffect, useRef, useState } from 'react';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, LogOut } from 'lucide-react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { AlertBanner, Avatar, Button } from '@/components/ui';
import { ConnectedAppIcon } from '@/components/ui/ConnectedAppIcon';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useIssueAppAuthCodeMutation } from '@/hooks/domain/connected-apps';
import { useCurrentProfileQuery } from '@/hooks/domain/members';
import { callIssueAppAuthCode } from '@/lib/domain/connected-apps';
import { supabase } from '@/lib/infrastructure';

export function ConnectAppPage() {
  const { appSlug } = useParams<{ appSlug: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const redirectUri = searchParams.get('redirect_uri')?.trim() ?? '';
  const stateParam = searchParams.get('state') ?? '';
  const forceConsent = searchParams.get('prompt') === 'consent';

  const authQuery = useAdminAuthQuery();
  const profileQuery = useCurrentProfileQuery();
  const issueMutation = useIssueAppAuthCodeMutation();
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const hasRedirectedRef = useRef(false);

  const hasValidParams = Boolean(appSlug && redirectUri);
  const session = authQuery.data?.session ?? null;

  const inspectQuery = useQuery({
    queryKey: ['connected-apps', 'connect', appSlug ?? '', redirectUri, forceConsent],
    queryFn: () =>
      callIssueAppAuthCode({
        app_slug: appSlug ?? '',
        redirect_uri: redirectUri,
        action: forceConsent ? 'inspect' : 'connect',
      }),
    enabled: hasValidParams && Boolean(session),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  const passthroughCode = inspectQuery.data?.code ?? null;

  useEffect(() => {
    if (!passthroughCode || !redirectUri || hasRedirectedRef.current) return;
    hasRedirectedRef.current = true;
    const targetUrl = new URL(redirectUri);
    targetUrl.searchParams.set('code', passthroughCode);
    if (stateParam) {
      targetUrl.searchParams.set('state', stateParam);
    }
    window.location.assign(targetUrl.toString());
  }, [passthroughCode, redirectUri, stateParam]);

  const handleContinue = async () => {
    if (!appSlug || !redirectUri) return;
    setActionError(null);

    try {
      const result = await issueMutation.mutateAsync({
        app_slug: appSlug,
        redirect_uri: redirectUri,
        action: 'issue',
      });

      if (!result.code) {
        setActionError('Unable to issue a sign-in code. Please try again.');
        return;
      }

      const targetUrl = new URL(redirectUri);
      targetUrl.searchParams.set('code', result.code);
      if (stateParam) {
        targetUrl.searchParams.set('state', stateParam);
      }
      window.location.assign(targetUrl.toString());
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to complete sign-in. Please try again.',
      );
    }
  };

  const handleSwitchAccount = async () => {
    setIsSwitchingAccount(true);
    const redirectTarget = `${location.pathname}${location.search}`;
    const loginParams = new URLSearchParams({ redirect: redirectTarget });
    try {
      await supabase.auth.signOut();
      navigate(`${ROUTE_PATHS.login}?${loginParams.toString()}`, { replace: true });
    } catch (err) {
      setIsSwitchingAccount(false);
      throw err;
    }
    setIsSwitchingAccount(false);
  };

  if (!hasValidParams) {
    return (
      <div className="mx-auto max-w-md py-12 px-4">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4">
          <AlertBanner
            variant="error"
            title="Invalid sign-in link"
            description="This connection link is missing required app details. Please return to the app and start sign-in again."
          />
          <Button
            type="button"
            variant="primaryOutline"
            className="w-full"
            onClick={() => navigate(ROUTE_PATHS.home)}
          >
            Go to Welcome Hub
          </Button>
        </div>
      </div>
    );
  }

  if (authQuery.isLoading) {
    return (
      <div className="mx-auto max-w-md py-12 px-4">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm text-center text-sm text-muted">
          Checking your Welcome Hub session…
        </div>
      </div>
    );
  }

  if (!session) {
    const redirectTarget = `${location.pathname}${location.search}`;
    const loginParams = new URLSearchParams({ redirect: redirectTarget });
    return <Navigate to={`${ROUTE_PATHS.login}?${loginParams.toString()}`} replace />;
  }

  if (inspectQuery.isLoading || passthroughCode) {
    return (
      <div className="mx-auto max-w-md py-12 px-4">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm text-center text-sm text-muted">
          {passthroughCode
            ? `Signing you in to ${inspectQuery.data?.app?.name ?? 'connected app'}…`
            : 'Verifying connected app…'}
        </div>
      </div>
    );
  }

  if (inspectQuery.isError || !inspectQuery.data?.app) {
    return (
      <div className="mx-auto max-w-md py-12 px-4">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4">
          <AlertBanner
            variant="error"
            title="This link isn't valid"
            description={
              inspectQuery.error instanceof Error
                ? inspectQuery.error.message
                : 'The requested app or redirect URL is not registered with Welcome Hub.'
            }
          />
          <Button
            type="button"
            variant="primaryOutline"
            className="w-full"
            onClick={() => navigate(ROUTE_PATHS.home)}
          >
            Return to Welcome Hub
          </Button>
        </div>
      </div>
    );
  }

  const app = inspectQuery.data.app;
  const alreadyLinked = Boolean(inspectQuery.data.already_linked);
  const signedInEmail = session.user.email ?? 'Signed-in account';
  const signedInName = profileQuery.data?.full_name ?? signedInEmail;
  const signedInAvatarKey = profileQuery.data?.avatar_object_key ?? null;

  return (
    <div className="mx-auto max-w-md py-12 px-4">
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <ConnectedAppIcon iconUrl={app.icon_url} name={app.name} size="lg" />
          <h1 className="text-xl font-bold text-text">Sign in to {app.name}</h1>
          {app.description && <p className="text-sm text-muted">{app.description}</p>}
        </div>

        <div className="rounded-xl border border-border bg-surface-subtle p-4 space-y-2 text-sm">
          <div className="flex items-center gap-3">
            <Avatar size="sm" name={signedInName} avatarObjectKey={signedInAvatarKey} />
            <div className="min-w-0">
              <p className="text-xs text-muted">Signed in as</p>
              <p className="font-medium text-text truncate">{signedInName}</p>
              {signedInName !== signedInEmail && (
                <p className="text-xs text-muted truncate">{signedInEmail}</p>
              )}
            </div>
          </div>
          {!alreadyLinked && (
            <p className="text-xs text-muted pt-2 border-t border-border">
              {app.name} will confirm your name, avatar, email, and volunteer access status with
              Welcome Hub. Your password and Welcome Hub session token are never shared.
            </p>
          )}
        </div>

        {actionError && (
          <AlertBanner variant="error" title="Sign-in failed" description={actionError} />
        )}

        <div className="flex flex-col gap-2.5">
          <Button
            type="button"
            variant="default"
            className="w-full justify-center"
            disabled={issueMutation.isPending || isSwitchingAccount}
            onClick={handleContinue}
          >
            {issueMutation.isPending ? 'Connecting…' : `Continue to ${app.name}`}
            <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-center"
            disabled={issueMutation.isPending || isSwitchingAccount}
            onClick={handleSwitchAccount}
          >
            <LogOut className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Use another account
          </Button>
        </div>
      </div>
    </div>
  );
}
