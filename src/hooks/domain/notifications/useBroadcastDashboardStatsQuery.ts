import { useQuery } from '@tanstack/react-query';

import {
  type BroadcastCampaignStat,
  type BroadcastDashboardStats,
  fetchBroadcastDashboardStats,
} from '@/lib/domain/notifications';

export type { BroadcastCampaignStat, BroadcastDashboardStats };

export const useBroadcastDashboardStatsQuery = () => {
  return useQuery({
    queryKey: ['admin', 'broadcast-dashboard-stats'],
    queryFn: fetchBroadcastDashboardStats,
  });
};
