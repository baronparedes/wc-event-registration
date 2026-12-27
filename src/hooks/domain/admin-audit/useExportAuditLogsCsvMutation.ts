import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type AdminAuditLogsFilters, exportAuditLogsCsv } from '@/lib/domain/admin-audit';

import { ADMIN_AUDIT_LOGS_QUERY_KEY } from './useAdminAuditLogsInfiniteQuery';

export function useExportAuditLogsCsvMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (filters: AdminAuditLogsFilters) => exportAuditLogsCsv(filters),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ADMIN_AUDIT_LOGS_QUERY_KEY] });
    },
  });
}
