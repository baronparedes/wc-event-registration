import { useEffect } from 'react';

import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

import type {
  RegistrationRealtimeEvent,
  RegistrationRealtimeEventType,
} from '@/lib/domain/registrations/types';
import { supabase } from '@/lib/infrastructure';

type RegistrationRow = {
  id?: unknown;
  event_id?: unknown;
  user_id?: unknown;
  status?: unknown;
  updated_at?: unknown;
};

export type UseRegistrationsRealtimeOptions = {
  onRegistrationChange: (event: RegistrationRealtimeEvent) => void;
  enabled?: boolean;
};

function isEventType(value: string): value is RegistrationRealtimeEventType {
  return value === 'INSERT' || value === 'UPDATE' || value === 'DELETE';
}

function toRegistrationEvent(
  payload: RealtimePostgresChangesPayload<RegistrationRow>,
): RegistrationRealtimeEvent | null {
  if (!isEventType(payload.eventType)) {
    return null;
  }

  const rawRow = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!rawRow || typeof rawRow !== 'object') {
    return null;
  }

  const row = rawRow as RegistrationRow;

  return {
    eventType: payload.eventType,
    id: typeof row.id === 'string' ? row.id : null,
    event_id: typeof row.event_id === 'string' ? row.event_id : null,
    user_id: typeof row.user_id === 'string' ? row.user_id : null,
    status: typeof row.status === 'string' ? row.status : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

/**
 * Subscribes to member registration changes (INSERT, UPDATE, DELETE) for a single event.
 * Consumers can refresh or invalidate caches immediately for cross-device freshness.
 */
export function useRegistrationsRealtime(
  eventId: string | undefined,
  options: UseRegistrationsRealtimeOptions,
) {
  const { onRegistrationChange, enabled = true } = options;

  useEffect(() => {
    if (!eventId || !enabled) {
      return;
    }

    const channel = supabase
      .channel(`event-registrations:${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'registrations',
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          const parsed = toRegistrationEvent(
            payload as RealtimePostgresChangesPayload<RegistrationRow>,
          );

          if (!parsed) return;

          onRegistrationChange(parsed);
        },
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[event-registrations] realtime subscription issue', {
            eventId,
            status,
            error,
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, eventId, onRegistrationChange]);
}
