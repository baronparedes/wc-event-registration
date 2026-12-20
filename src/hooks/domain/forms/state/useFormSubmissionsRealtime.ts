import { useEffect } from 'react';

import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

import type {
  FormSubmissionRealtimeEvent,
  FormSubmissionRealtimeEventType,
} from '@/lib/domain/forms/types';
import { supabase } from '@/lib/infrastructure';

type FormSubmissionRow = {
  id?: unknown;
  form_id?: unknown;
  user_id?: unknown;
  status?: unknown;
  updated_at?: unknown;
};

export type UseFormSubmissionsRealtimeOptions = {
  onSubmissionChange: (event: FormSubmissionRealtimeEvent) => void;
  enabled?: boolean;
};

function isEventType(value: string): value is FormSubmissionRealtimeEventType {
  return value === 'INSERT' || value === 'UPDATE' || value === 'DELETE';
}

function toFormSubmissionEvent(
  payload: RealtimePostgresChangesPayload<FormSubmissionRow>,
): FormSubmissionRealtimeEvent | null {
  if (!isEventType(payload.eventType)) {
    return null;
  }

  const rawRow = payload.eventType === 'DELETE' ? payload.old : payload.new;
  if (!rawRow || typeof rawRow !== 'object') {
    return null;
  }

  const row = rawRow as FormSubmissionRow;

  return {
    eventType: payload.eventType,
    id: typeof row.id === 'string' ? row.id : null,
    form_id: typeof row.form_id === 'string' ? row.form_id : null,
    user_id: typeof row.user_id === 'string' ? row.user_id : null,
    status: typeof row.status === 'string' ? row.status : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

/**
 * Subscribes to form submission changes (INSERT, UPDATE, DELETE) for a single form.
 * Consumers can refresh or invalidate caches immediately for cross-device freshness.
 */
export function useFormSubmissionsRealtime(
  formId: string | undefined,
  options: UseFormSubmissionsRealtimeOptions,
) {
  const { onSubmissionChange, enabled = true } = options;

  useEffect(() => {
    if (!formId || !enabled) {
      return;
    }

    const channel = supabase
      .channel(`form-submissions:${formId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'form_submissions',
          filter: `form_id=eq.${formId}`,
        },
        (payload) => {
          const parsed = toFormSubmissionEvent(
            payload as RealtimePostgresChangesPayload<FormSubmissionRow>,
          );

          if (!parsed) return;

          onSubmissionChange(parsed);
        },
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[form-submissions] realtime subscription issue', {
            formId,
            status,
            error,
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, formId, onSubmissionChange]);
}
