import { useMutation } from '@tanstack/react-query';

import {
  type IssueAppAuthCodePayload,
  type IssueAppAuthCodeResponse,
  callIssueAppAuthCode,
} from '@/lib/domain/connected-apps';

export function useIssueAppAuthCodeMutation() {
  return useMutation<IssueAppAuthCodeResponse, Error, IssueAppAuthCodePayload>({
    mutationFn: (payload) => callIssueAppAuthCode(payload),
  });
}
