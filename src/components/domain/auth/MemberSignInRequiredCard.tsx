import { Lock, LogIn, ShieldAlert } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Button, EmptyState, SectionCard } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminLogoutMutation } from '@/hooks/domain/auth';

export type MemberAuthFailureReason = 'unauthenticated' | 'kiosk' | 'not_a_member';

type MemberSignInRequiredCardProps = {
  entityLabel: 'form' | 'event';
  authReason?: MemberAuthFailureReason;
};

export function MemberSignInRequiredCard({
  entityLabel,
  authReason = 'unauthenticated',
}: MemberSignInRequiredCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const logoutMutation = useAdminLogoutMutation();

  const isNotAMember = authReason === 'not_a_member';
  const isKiosk = authReason === 'kiosk';

  function buildLoginRedirectUrl(): string {
    const returnPath = `${location.pathname}${location.search}`;
    const loginSearchParams = new URLSearchParams({ redirect: returnPath });
    return `${ROUTE_PATHS.login}?${loginSearchParams.toString()}`;
  }

  function handleSignInRedirect() {
    navigate(buildLoginRedirectUrl());
  }

  async function handleSignOut() {
    try {
      await logoutMutation.mutateAsync();
      toast.success('Signed out. Please sign in with your member account.');
      navigate(buildLoginRedirectUrl(), { replace: true });
    } catch {
      toast.error('Failed to sign out. Please try again.');
    }
  }

  const title = isNotAMember ? 'Verified Member Account Required' : 'Member Sign-In Required';
  let description = `This ${entityLabel} is only available to signed-in members. Sign in with your member account to continue.`;
  if (isNotAMember) {
    description = `This ${entityLabel} is only available to verified members. Your current signed-in account is not linked to a member profile.`;
  } else if (isKiosk) {
    description = `This ${entityLabel} is only available to signed-in members on their own account and cannot be accessed from a kiosk session.`;
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <SectionCard>
        <EmptyState
          icon={
            isNotAMember ? (
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Lock className="h-6 w-6" aria-hidden="true" />
            )
          }
          title={title}
          description={description}
          action={
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              {!isNotAMember && !isKiosk && (
                <Button type="button" variant="default" onClick={handleSignInRedirect}>
                  <LogIn className="mr-2 h-4 w-4" aria-hidden="true" />
                  Sign In
                </Button>
              )}
              {isNotAMember && (
                <Button
                  type="button"
                  variant="primaryOutline"
                  onClick={handleSignOut}
                  disabled={logoutMutation.isPending}
                >
                  {logoutMutation.isPending ? 'Signing out...' : 'Sign Out'}
                </Button>
              )}
              <Button
                type="button"
                variant={isNotAMember || isKiosk ? 'default' : 'primaryOutline'}
                onClick={() => navigate(ROUTE_PATHS.home)}
              >
                Go Home
              </Button>
            </div>
          }
        />
      </SectionCard>
    </section>
  );
}
