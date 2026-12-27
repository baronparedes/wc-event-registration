import { useInfiniteQuery } from '@tanstack/react-query';

import {
  type AdminAuditLogsCursor,
  type AdminAuditLogsFilters,
  listAdminAuditLogs,
} from '@/lib/domain/admin-audit';

export const ADMIN_AUDIT_LOGS_QUERY_KEY = 'admin-audit-logs';

export function useAdminAuditLogsInfiniteQuery(filters: AdminAuditLogsFilters, limit = 50) {
  return useInfiniteQuery({
    queryKey: [ADMIN_AUDIT_LOGS_QUERY_KEY, 'list', filters, limit] as const,
    initialPageParam: null as AdminAuditLogsCursor | null,
    queryFn: ({ pageParam }) =>
      listAdminAuditLogs({
        cursor: pageParam,
        limit,
        filters,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
