import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type ApprovalDecisionResponse,
  type SubmitApprovalDecisionInput,
  submitApprovalDecision,
} from '@/lib/domain/approvals';

import { APPROVAL_REQUESTS_QUERY_KEY } from '../queries/useApprovalRequestsQuery';
import { APPROVAL_REVIEW_QUERY_KEY } from '../queries/useApprovalReviewQuery';
import { MY_ASSIGNED_APPROVALS_QUERY_KEY } from '../queries/useMyAssignedApprovalsQuery';

export function useSubmitApprovalDecisionMutation() {
  const queryClient = useQueryClient();

  return useMutation<ApprovalDecisionResponse, Error, SubmitApprovalDecisionInput>({
    mutationFn: (input) => submitApprovalDecision(input),
    onSuccess: (_, variables) => {
      // Invalidate general approval requests query
      queryClient.invalidateQueries({ queryKey: APPROVAL_REQUESTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: MY_ASSIGNED_APPROVALS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['admin-members-excuses-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-members-excuses'] });

      // Invalidate recruitment views when submitting a DGroup endorsement decision
      if (variables.attestation_answers) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() });
        queryClient.invalidateQueries({ queryKey: ['admin-recruitment-application'] });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentApplication() });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentAssignments() });
      }

      // Invalidate specific token review query if applicable
      if (variables.token) {
        queryClient.invalidateQueries({
          queryKey: [...APPROVAL_REVIEW_QUERY_KEY, variables.token],
        });
      }
    },
  });
}
