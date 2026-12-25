import { useEffect } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/infrastructure';

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;

export function useNotificationsRealtime(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data?.session?.user) return;

      channel = supabase
        .channel(`app_notification_recipients_${data.session.user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'app_notification_recipients',
            filter: `user_id=eq.${data.session.user.id}`,
          },
          () => {
            void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
          },
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [enabled, queryClient]);
}
