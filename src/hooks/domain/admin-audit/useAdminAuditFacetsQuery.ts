import { useQuery } from '@tanstack/react-query';

import { getAdminAuditLogFacets } from '@/lib/domain/admin-audit';

import { ADMIN_AUDIT_LOGS_QUERY_KEY } from './useAdminAuditLogsInfiniteQuery';

export function useAdminAuditFacetsQuery() {
  return useQuery({
    queryKey: [ADMIN_AUDIT_LOGS_QUERY_KEY, 'facets'] as const,
    queryFn: () => getAdminAuditLogFacets(),
    staleTime: 60_000,
  });
}
