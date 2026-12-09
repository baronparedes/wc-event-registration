import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type AttendanceSettings,
  type UpdateAttendanceSettingsInput,
  updateAttendanceSettings,
} from '@/lib/domain/attendance';

/** Updates event attendance settings and refreshes settings cache on success. */
export function useUpdateAttendanceSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateAttendanceSettingsInput): Promise<AttendanceSettings> =>
      updateAttendanceSettings(payload),
    onSuccess: (_settings, variables) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.adminAttendanceSettings(variables.event_id),
      });
    },
  });
}
