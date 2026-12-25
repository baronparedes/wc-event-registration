import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { callIssueAppAuthCode } from '@/lib/domain/connected-apps';

export interface UseConnectAppInspectQueryOptions {
  appSlug?: string;
  redirectUri: string;
  forceConsent: boolean;
  enabled: boolean;
}

export function useConnectAppInspectQuery({
  appSlug,
  redirectUri,
  forceConsent,
  enabled,
}: UseConnectAppInspectQueryOptions) {
  return useQuery({
    queryKey: connectedAppsKeys.connectInspect(appSlug ?? '', redirectUri, forceConsent),
    queryFn: () =>
      callIssueAppAuthCode({
        app_slug: appSlug ?? '',
        redirect_uri: redirectUri,
        action: forceConsent ? 'inspect' : 'connect',
      }),
    enabled,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}
