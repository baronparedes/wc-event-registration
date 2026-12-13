import { useMemo, useState } from 'react';

import { AlertCircle, UserCheck } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import { AdminPageShell } from '@/components/layout';
import { ButtonGroup, EmptyState } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useMyAssignedApprovalsQuery,
  useSubmitApprovalDecisionMutation,
} from '@/hooks/domain/approvals';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useIsMobileViewport } from '@/hooks/utils';
import type { ApprovalRequest, ApprovalStatus } from '@/lib/domain/approvals';
import {
  ApprovalInspectDialog,
  ApprovalsMobileList,
  ApprovalsTable,
} from '@/pages/admin/approvals/components';

const STATUS_OPTIONS: Array<{ value: ApprovalStatus | 'all'; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Declined' },
  { value: 'all', label: 'All' },
];

export function MyApprovalsPage() {
  const authQuery = useAdminAuthQuery();
  const location = useLocation();
  const isMobileViewport = useIsMobileViewport();
  const [selectedStatus, setSelectedStatus] = useState<ApprovalStatus | 'all'>('pending');
  const [inspectingRequest, setInspectingRequest] = useState<ApprovalRequest | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');

  const hasSession = Boolean(authQuery.data?.session);
  const {
    data: allRequests = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useMyAssignedApprovalsQuery(hasSession);
  const { mutate: submitDecision, isPending: isSubmitting } = useSubmitApprovalDecisionMutation();

  const requests = useMemo(() => {
    if (selectedStatus === 'all') return allRequests;
    return allRequests.filter((r) => r.status === selectedStatus);
  }, [allRequests, selectedStatus]);

  const attestationAnswers = (() => {
    const raw = inspectingRequest?.metadata?.attestation_answers;
    if (!raw) return null;
    if (typeof raw === 'object') {
      return raw as Record<string, unknown>;
    }
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  })();

  if (authQuery.isLoading) {
    return (
      <AdminPageShell>
        <AdminPageShell.Content isLoading={true} loadingMessage="Loading your approvals...">
          {null}
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  if (!hasSession) {
    const redirectTarget = `${location.pathname}${location.search}${location.hash}`;
    const loginSearchParams = new URLSearchParams({ redirect: redirectTarget });
    return <Navigate to={`${ROUTE_PATHS.login}?${loginSearchParams.toString()}`} replace />;
  }

  const openInspectRequest = (req: ApprovalRequest) => {
    setInspectingRequest(req);
    setDecisionNotes(req.decision_notes || '');
  };

  const closeInspectRequest = () => {
    setInspectingRequest(null);
    setDecisionNotes('');
  };

  const handleDecision = (decision: 'approved' | 'rejected') => {
    if (!inspectingRequest) return;

    if (decision === 'rejected' && !decisionNotes.trim()) {
      toast.error('Please enter a note explaining why this request is being declined.');
      return;
    }

    submitDecision(
      {
        approval_id: inspectingRequest.id,
        decision,
        notes: decisionNotes.trim() || null,
      },
      {
        onSuccess: (data) => {
          toast.success(data.message || `Request ${decision} successfully`);
          closeInspectRequest();
          refetch();
        },
        onError: (err) => {
          toast.error(err.message || 'Failed to submit decision');
        },
      },
    );
  };

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[{ label: 'Hub', to: ROUTE_PATHS.home }, { label: 'My Approvals' }]}
        title="My Approvals"
        description="Review and process approval requests assigned directly to you or to your role."
      />

      <AdminPageShell.Filters>
        <ButtonGroup
          options={STATUS_OPTIONS}
          value={selectedStatus}
          onChange={setSelectedStatus}
          size="sm"
        />
      </AdminPageShell.Filters>

      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading assigned approvals...">
        {isError && (
          <div className="flex items-center gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-5 text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-medium">
              {error?.message || 'Failed to load assigned approvals.'}
            </p>
          </div>
        )}

        {!isError && requests.length === 0 && (
          <div className="rounded-2xl border border-border bg-surface px-6 py-12 text-center">
            <EmptyState
              icon={<UserCheck className="h-6 w-6 text-muted" />}
              title="No approvals found"
              description={
                selectedStatus === 'pending'
                  ? 'You have no pending approval requests assigned to you or your role.'
                  : 'No approval requests match this status filter.'
              }
            />
          </div>
        )}

        {!isError && requests.length > 0 && (
          <div>
            {isMobileViewport ? (
              <ApprovalsMobileList requests={requests} onInspect={openInspectRequest} />
            ) : (
              <ApprovalsTable requests={requests} onInspect={openInspectRequest} />
            )}
          </div>
        )}
      </AdminPageShell.Content>

      <ApprovalInspectDialog
        request={inspectingRequest}
        onClose={closeInspectRequest}
        canDelegate={false}
        canDecide={true}
        isOverrideDecision={false}
        slodUsers={[]}
        isLoadingSlod={false}
        delegatedEmail=""
        onDelegatedEmailChange={() => {}}
        onDelegate={() => {}}
        isDelegating={false}
        decisionNotes={decisionNotes}
        onDecisionNotesChange={setDecisionNotes}
        onDecision={handleDecision}
        isSubmitting={isSubmitting}
        attestationAnswers={attestationAnswers}
      />
    </AdminPageShell>
  );
}

export default MyApprovalsPage;
