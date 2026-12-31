import { useState } from 'react';

import { Bot, CheckCheck, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';

import { Badge, Button, ButtonGroup, EmptyState, FormSelectField, Spinner } from '@/components/ui';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAgentReviewersQuery,
  useRecruitmentAgentQueueQuery,
  useResolveRecruitmentAgentProposalMutation,
  useRunRecruitmentAgentMutation,
} from '@/hooks/domain/recruitment';
import type {
  RecruitmentAgentCategory,
  RecruitmentAgentProposal,
  RecruitmentAgentProposedPayload,
} from '@/lib/domain/recruitment';

import { AgentProposalCard } from './AgentProposalCard';

interface RecruitmentAgentQueuePanelProps {
  onOpenApplicant: (applicationId: string) => void;
}

type QueueStatusFilter = 'pending' | 'executed' | 'dismissed' | 'failed';
type CategoryFilter = 'all' | RecruitmentAgentCategory;

const STATUS_FILTER_OPTIONS: Array<{ value: QueueStatusFilter; label: string }> = [
  { value: 'pending', label: 'Pending Review' },
  { value: 'executed', label: 'Executed' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'failed', label: 'Failed' },
];

const CATEGORY_FILTER_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'all', label: 'All Workflows' },
  { value: 'scheduling', label: 'Scheduling' },
  { value: 'follow_up', label: 'Follow-Ups' },
  { value: 'progression', label: 'Progression' },
  { value: 'screening', label: 'Screening' },
];

const SCAN_SCOPE_OPTIONS = [
  { value: '', label: 'Scan All Workflows' },
  { value: 'scheduling', label: 'Focus: Scheduling & Coaches' },
  { value: 'follow_up', label: 'Focus: Follow-Ups & Endorsements' },
  { value: 'progression', label: 'Focus: Progression & Archiving' },
  { value: 'screening', label: 'Focus: New Applicant Screening' },
];

function formatScanTimestamp(iso?: string | null): string {
  if (!iso) return 'Never scanned';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function RecruitmentAgentQueuePanel({ onOpenApplicant }: RecruitmentAgentQueuePanelProps) {
  const { can } = useAdminAuthQuery();
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>('pending');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [scanScope, setScanScope] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const categoryParam = categoryFilter === 'all' ? undefined : categoryFilter;
  const { data, isLoading, isError, error } = useRecruitmentAgentQueueQuery({
    status: statusFilter,
    category: categoryParam,
  });

  const { data: reviewers = [] } = useAgentReviewersQuery();
  const runScanMutation = useRunRecruitmentAgentMutation();
  const resolveMutation = useResolveRecruitmentAgentProposalMutation();

  const proposals = data?.proposals ?? [];
  const latestRun = data?.latestRun ?? null;

  const canApproveProposal = (proposal: RecruitmentAgentProposal) =>
    can(proposal.required_permission) || can('canManageRecruitment');

  const selectablePendingIds = proposals
    .filter((p) => p.status === 'pending' && canApproveProposal(p))
    .map((p) => p.id);

  const activeSelectedIds = selectedIds.filter((id) => selectablePendingIds.includes(id));

  const handleScanPipeline = () => {
    runScanMutation.mutate(
      {
        triggerSource: 'ui_scan',
        category: scanScope ? (scanScope as RecruitmentAgentCategory) : undefined,
      },
      {
        onSuccess: (res) => {
          setStatusFilter('pending');
          setSelectedIds([]);
          const count = res.run?.proposals_created ?? res.proposals?.length ?? 0;
          toast.success(
            count > 0
              ? `Hub AI scanned the pipeline and staged ${count} proposal${count === 1 ? '' : 's'} for review.`
              : 'Hub AI scanned the pipeline. No new actions needed right now.',
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Failed to run recruitment agent scan');
        },
      },
    );
  };

  const handleToggleSelect = (proposalId: string) => {
    setSelectedIds((prev) =>
      prev.includes(proposalId) ? prev.filter((id) => id !== proposalId) : [...prev, proposalId],
    );
  };

  const handleToggleSelectAll = () => {
    if (activeSelectedIds.length === selectablePendingIds.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectablePendingIds);
    }
  };

  const handleResolveSingle = (
    decision: 'approve' | 'dismiss',
    proposalId: string,
    editedPayload?: RecruitmentAgentProposedPayload,
  ) => {
    setResolvingId(proposalId);
    resolveMutation.mutate(
      {
        decision,
        proposalIds: [proposalId],
        editedPayloads: editedPayload ? { [proposalId]: editedPayload } : undefined,
      },
      {
        onSuccess: (res) => {
          setSelectedIds((prev) => prev.filter((id) => id !== proposalId));
          const outcome = res.outcomes[0];
          if (outcome?.status === 'failed') {
            toast.error(outcome.message);
          } else {
            toast.success(
              outcome?.message ||
                (decision === 'approve' ? 'Proposal executed' : 'Proposal dismissed'),
            );
          }
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Failed to resolve proposal');
        },
        onSettled: () => setResolvingId(null),
      },
    );
  };

  const handleBatchResolve = (decision: 'approve' | 'dismiss') => {
    if (activeSelectedIds.length === 0) return;
    resolveMutation.mutate(
      {
        decision,
        proposalIds: activeSelectedIds,
      },
      {
        onSuccess: (res) => {
          setSelectedIds([]);
          if (res.failedCount === 0) {
            toast.success(
              decision === 'approve'
                ? `Executed ${res.succeededCount} proposal${res.succeededCount === 1 ? '' : 's'}.`
                : `Dismissed ${res.succeededCount} proposal${res.succeededCount === 1 ? '' : 's'}.`,
            );
          } else {
            toast.warning(
              `${res.succeededCount} succeeded, ${res.failedCount} failed. Check the Failed tab for details.`,
            );
          }
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Batch action failed');
        },
      },
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Control & Executive Summary Card */}
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-text">Hub AI Recruitment Agent</h2>
                <Badge variant="outline" className="text-xs">
                  Human-in-the-Loop
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Last scan: {formatScanTimestamp(latestRun?.completed_at ?? latestRun?.created_at)}
                {latestRun ? ` · ${latestRun.applicants_scanned} applicants analyzed` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="sm:w-64">
              <FormSelectField
                placeholder=""
                ariaLabel="Agent Scan Focus"
                value={scanScope}
                onChange={setScanScope}
                options={SCAN_SCOPE_OPTIONS}
              />
            </div>
            <Button
              type="button"
              variant="default"
              disabled={runScanMutation.isPending}
              onClick={handleScanPipeline}
              className="w-full sm:w-auto"
            >
              {runScanMutation.isPending ? (
                <Spinner size="sm" className="mr-2" aria-hidden="true" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              {runScanMutation.isPending ? 'Scanning Pipeline...' : 'Scan Pipeline'}
            </Button>
          </div>
        </div>

        {latestRun?.executive_summary && (
          <div className="mt-4 rounded-xl border border-border bg-surface-subtle p-3.5 text-sm leading-relaxed text-text">
            {latestRun.executive_summary}
          </div>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ButtonGroup
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            setSelectedIds([]);
          }}
          options={STATUS_FILTER_OPTIONS}
          ariaLabel="Filter proposals by status"
          size="sm"
        />

        <ButtonGroup
          value={categoryFilter}
          onChange={(val) => {
            setCategoryFilter(val);
            setSelectedIds([]);
          }}
          options={CATEGORY_FILTER_OPTIONS}
          ariaLabel="Filter proposals by workflow category"
          size="sm"
        />
      </div>

      {/* Batch Action Bar */}
      {statusFilter === 'pending' && selectablePendingIds.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-text">
            <input
              type="checkbox"
              checked={
                activeSelectedIds.length > 0 &&
                activeSelectedIds.length === selectablePendingIds.length
              }
              onChange={handleToggleSelectAll}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <span>
              {activeSelectedIds.length > 0
                ? `${activeSelectedIds.length} of ${selectablePendingIds.length} selected`
                : `Select all ${selectablePendingIds.length} approvable proposals`}
            </span>
          </label>

          {activeSelectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={resolveMutation.isPending}
                onClick={() => handleBatchResolve('dismiss')}
              >
                <X className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Dismiss Selected ({activeSelectedIds.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={resolveMutation.isPending}
                onClick={() => handleBatchResolve('approve')}
              >
                {resolveMutation.isPending ? (
                  <Spinner size="sm" className="mr-1.5" aria-hidden="true" />
                ) : (
                  <CheckCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                Approve Selected ({activeSelectedIds.length})
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Queue List */}
      {(() => {
        if (isLoading) {
          return (
            <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-border bg-surface">
              <Spinner size="lg" />
            </div>
          );
        }
        if (isError) {
          return (
            <div className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-center text-sm text-danger">
              {error instanceof Error ? error.message : 'Failed to load recruitment agent queue.'}
            </div>
          );
        }
        if (proposals.length === 0) {
          return (
            <div className="rounded-2xl border border-border bg-surface px-6 py-12">
              <EmptyState
                icon={<Bot className="h-8 w-8 text-muted" />}
                title={
                  statusFilter === 'pending'
                    ? 'Review queue is clear'
                    : `No ${statusFilter} proposals found`
                }
                description={
                  statusFilter === 'pending'
                    ? 'Click "Scan Pipeline" to analyze active applicants and stage recommended scheduling, follow-up, progression, and screening actions.'
                    : 'Proposals matching this status and workflow filter will appear here.'
                }
              />
            </div>
          );
        }
        return (
          <div className="space-y-3">
            {proposals.map((proposal) => (
              <AgentProposalCard
                key={proposal.id}
                proposal={proposal}
                reviewers={reviewers}
                canApprove={canApproveProposal(proposal)}
                isSelected={activeSelectedIds.includes(proposal.id)}
                isResolving={
                  resolveMutation.isPending &&
                  (resolvingId === proposal.id || activeSelectedIds.includes(proposal.id))
                }
                onToggleSelect={handleToggleSelect}
                onApprove={(id, edited) => handleResolveSingle('approve', id, edited)}
                onDismiss={(id) => handleResolveSingle('dismiss', id)}
                onOpenApplicant={onOpenApplicant}
              />
            ))}
          </div>
        );
      })()}
    </div>
  );
}
