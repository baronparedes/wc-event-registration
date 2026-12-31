import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecruitmentAgentProposal } from '@/lib/domain/recruitment';

import { RecruitmentAgentQueuePanel } from '../RecruitmentAgentQueuePanel';

const mockCan = vi.fn<(permission: string) => boolean>();
const mockRunScanMutate = vi.fn();
const mockResolveMutate = vi.fn();
const mockUseQueueQuery = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: mockCan,
  }),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useRecruitmentAgentQueueQuery: (params: unknown) => mockUseQueueQuery(params),
  useAgentReviewersQuery: () => ({
    data: [
      {
        id: 'coach-1',
        name: 'Test Coach One',
        full_name: 'Test Coach One',
        nickname: 'Test Coach',
        email: 'coach@example.com',
        role: 'Prayer Coach',
        gender: 'Male',
        avatar_object_key: null,
      },
      {
        id: 'oic-male',
        name: 'Test OIC Male',
        full_name: 'Test OIC Male',
        nickname: 'Test OIC M',
        email: 'oicm@example.com',
        role: 'OIC',
        gender: 'Male',
        avatar_object_key: null,
      },
      {
        id: 'oic-female',
        name: 'Test OIC Female',
        full_name: 'Test OIC Female',
        nickname: 'Test OIC F',
        email: 'oicf@example.com',
        role: 'OIC',
        gender: 'Female',
        avatar_object_key: null,
      },
    ],
  }),
  useRunRecruitmentAgentMutation: () => ({
    mutate: mockRunScanMutate,
    isPending: false,
  }),
  useResolveRecruitmentAgentProposalMutation: () => ({
    mutate: mockResolveMutate,
    isPending: false,
  }),
}));

const sampleProposals: RecruitmentAgentProposal[] = [
  {
    id: 'prop-1',
    run_id: 'run-1',
    application_id: 'app-1',
    category: 'follow_up',
    action_type: 'send_follow_up_email',
    priority: 'high',
    status: 'pending',
    title: 'Follow up with stalled applicant',
    rationale: 'No activity for 14 days on Step 2.',
    proposed_payload: {
      subject: 'Checking in on your Welcome Center application',
      email_body: 'Hi, we would love to schedule your interview.',
      viber_sms_text: 'Hi! Checking in on your Welcome Center interview schedule.',
    },
    edited_payload: null,
    dedupe_key: 'app-1:send_follow_up_email:2',
    required_permission: 'canReviewRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T08:00:00Z',
    updated_at: '2026-12-30T08:00:00Z',
    applicant: {
      id: 'app-1',
      full_name: 'Test Applicant One',
      nickname: 'Test One',
      gender: 'Male',
      email: 'one@example.com',
      phone: '09171234567',
      desired_role: 'Usher',
      confirmed_role: null,
      current_step: 2,
      avatar_object_key: null,
    },
  },
  {
    id: 'prop-2',
    run_id: 'run-1',
    application_id: 'app-2',
    category: 'progression',
    action_type: 'archive_applicant',
    priority: 'low',
    status: 'pending',
    title: 'Archive unresponsive applicant',
    rationale: 'No response for 35 days.',
    proposed_payload: {
      archive_reason: 'Unresponsive for over 30 days',
    },
    edited_payload: null,
    dedupe_key: 'app-2:archive_applicant:2',
    required_permission: 'canManageRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T07:00:00Z',
    updated_at: '2026-12-30T07:00:00Z',
    applicant: {
      id: 'app-2',
      full_name: 'Test Applicant Two',
      nickname: 'Test Two',
      gender: 'Female',
      email: 'two@example.com',
      phone: null,
      desired_role: 'Prayer Coach',
      confirmed_role: null,
      current_step: 2,
      avatar_object_key: null,
    },
  },
  {
    id: 'prop-3',
    run_id: 'run-1',
    application_id: null,
    category: 'scheduling',
    action_type: 'batch_schedule_orientation',
    priority: 'medium',
    status: 'pending',
    title: 'Batch Schedule Step 3 Orientation',
    rationale: '2 applicants ready for orientation.',
    proposed_payload: {
      step_number: 3,
      scheduled_at: '2027-01-03T10:30:00+08:00',
      assigned_reviewer_id: 'coach-1',
      assigned_reviewer_name: 'Test Coach One',
      application_ids: ['app-1', 'app-2'],
      applicant_names: ['Test Applicant One', 'Test Applicant Two'],
    },
    edited_payload: null,
    dedupe_key: 'batch:3',
    required_permission: 'canManageRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T06:00:00Z',
    updated_at: '2026-12-30T06:00:00Z',
    applicant: null,
  },
  {
    id: 'prop-4',
    run_id: 'run-1',
    application_id: 'app-1',
    category: 'screening',
    action_type: 'screening_triage',
    priority: 'medium',
    status: 'pending',
    title: 'Screen new applicant survey',
    rationale: 'Strong 20-Q doctrinal score.',
    proposed_payload: {
      triage_summary: 'Scored 19/20 on biblical survey.',
      triage_flags: ['Strong Doctrinal Score'],
      recommended_role: 'Usher',
    },
    edited_payload: null,
    dedupe_key: 'app-1:screening:1',
    required_permission: 'canReviewRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T05:00:00Z',
    updated_at: '2026-12-30T05:00:00Z',
    applicant: {
      id: 'app-1',
      full_name: 'Test Applicant One',
      nickname: 'Test One',
      gender: 'Male',
      email: 'one@example.com',
      phone: '639171234567',
      desired_role: 'Usher',
      confirmed_role: null,
      current_step: 1,
      avatar_object_key: null,
    },
  },
  {
    id: 'prop-5',
    run_id: 'run-1',
    application_id: 'app-2',
    category: 'follow_up',
    action_type: 'resend_endorsement',
    priority: 'high',
    status: 'pending',
    title: 'Resend DGroup Endorsement',
    rationale: 'Endorsement pending 8 days.',
    proposed_payload: {},
    edited_payload: null,
    dedupe_key: 'app-2:resend:1',
    required_permission: 'canReviewRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T04:00:00Z',
    updated_at: '2026-12-30T04:00:00Z',
    applicant: {
      id: 'app-2',
      full_name: 'Test Applicant Two',
      nickname: 'Test Two',
      gender: 'Female',
      email: 'two@example.com',
      phone: null,
      desired_role: 'Prayer Coach',
      confirmed_role: null,
      current_step: 3,
      avatar_object_key: null,
    },
  },
  {
    id: 'prop-6',
    run_id: 'run-1',
    application_id: 'app-1',
    category: 'progression',
    action_type: 'complete_step',
    priority: 'medium',
    status: 'pending',
    title: 'Complete Step 2 Interview',
    rationale: 'Scheduled session passed with assigned coach.',
    proposed_payload: { step_number: 2 },
    edited_payload: null,
    dedupe_key: 'app-1:complete:2',
    required_permission: 'canManageRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T03:00:00Z',
    updated_at: '2026-12-30T03:00:00Z',
    applicant: {
      id: 'app-1',
      full_name: 'Test Applicant One',
      nickname: 'Test One',
      gender: 'Male',
      email: 'one@example.com',
      phone: '09171234567',
      desired_role: 'Usher',
      confirmed_role: null,
      current_step: 2,
      avatar_object_key: null,
    },
  },
];

function renderPanel(onOpenApplicant = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RecruitmentAgentQueuePanel onOpenApplicant={onOpenApplicant} />
    </QueryClientProvider>,
  );
}

describe('RecruitmentAgentQueuePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockReturnValue(true);
    mockUseQueueQuery.mockReturnValue({
      data: {
        latestRun: {
          id: 'run-1',
          triggered_by: 'admin-1',
          trigger_source: 'ui_scan',
          scope_filters: {},
          status: 'completed',
          executive_summary: '2 applicants need attention this week.',
          applicants_scanned: 12,
          proposals_created: 6,
          model_name: 'gemini-3.5-flash-lite',
          error_message: null,
          created_at: '2026-12-30T08:00:00Z',
          completed_at: '2026-12-30T08:00:05Z',
        },
        proposals: sampleProposals,
        pendingCount: 6,
      },
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders executive summary, all action types, and triggers on-demand scan', () => {
    const onOpenApplicant = vi.fn();
    mockRunScanMutate.mockImplementation((_payload, opts) => {
      opts?.onSuccess?.({ run: { proposals_created: 2 }, proposals: [] });
    });

    renderPanel(onOpenApplicant);

    expect(screen.getByText('2 applicants need attention this week.')).toBeInTheDocument();
    expect(screen.getByText('Follow up with stalled applicant')).toBeInTheDocument();
    expect(screen.getByText('Batch Schedule Step 3 Orientation')).toBeInTheDocument();
    expect(screen.getByText('Screen new applicant survey')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Scan Pipeline/i }));
    expect(mockRunScanMutate).toHaveBeenCalledWith(
      { triggerSource: 'ui_scan', category: undefined },
      expect.any(Object),
    );

    const openButtons = screen.getAllByRole('button', { name: /Open Applicant/i });
    fireEvent.click(openButtons[0]);
    expect(onOpenApplicant).toHaveBeenCalledWith('app-1');
  });

  it('supports inline editing for email, archive, scheduling, triage, and notes before approving', () => {
    mockResolveMutate.mockImplementation((_payload, opts) => {
      opts?.onSuccess?.({
        outcomes: [{ proposalId: 'prop-1', status: 'executed', message: 'Sent' }],
      });
      opts?.onSettled?.();
    });

    renderPanel();

    const editButtons = screen.getAllByRole('button', { name: /Edit Inline/i });

    // Edit follow-up email (prop-1)
    fireEvent.click(editButtons[0]);
    fireEvent.change(screen.getByLabelText('Email Subject'), {
      target: { value: 'Updated Follow-Up Subject' },
    });
    fireEvent.change(screen.getByLabelText('Email Body'), {
      target: { value: 'Updated body' },
    });
    fireEvent.change(screen.getByLabelText('Viber / SMS Copy (Optional)'), {
      target: { value: 'Updated viber' },
    });

    // Edit archive reason (prop-2)
    fireEvent.click(editButtons[1]);
    fireEvent.change(screen.getByLabelText('Archive Reason'), {
      target: { value: 'Updated archive reason' },
    });

    // Edit scheduling date (prop-3)
    fireEvent.click(editButtons[2]);
    fireEvent.change(screen.getByLabelText('Session Date & Time (PHT)'), {
      target: { value: '2027-01-10T10:30' },
    });

    // Edit triage summary (prop-4)
    fireEvent.click(editButtons[3]);
    fireEvent.change(screen.getByLabelText('Screening Triage Note (Saved to Step 1)'), {
      target: { value: 'Updated triage summary' },
    });

    // Edit reviewer notes (prop-5)
    fireEvent.click(editButtons[4]);
    fireEvent.change(screen.getByLabelText('Reviewer Notes (Optional)'), {
      target: { value: 'Follow-up note' },
    });

    const approveButtons = screen.getAllByRole('button', { name: /Approve & Execute/i });
    fireEvent.click(approveButtons[0]);

    expect(mockResolveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        decision: 'approve',
        proposalIds: ['prop-1'],
        editedPayloads: expect.objectContaining({
          'prop-1': expect.objectContaining({
            subject: 'Updated Follow-Up Subject',
            email_body: 'Updated body',
            viber_sms_text: 'Updated viber',
          }),
        }),
      }),
      expect.any(Object),
    );
  });

  it('supports batch selection, batch approve, batch dismiss, and single dismiss', () => {
    mockResolveMutate.mockImplementation((_payload, opts) => {
      opts?.onSuccess?.({ succeededCount: 6, failedCount: 0, outcomes: [] });
      opts?.onSettled?.();
    });

    renderPanel();

    // Select all checkbox
    const selectAllCheckbox = screen.getByLabelText(/Select all 6 approvable proposals/i);
    fireEvent.click(selectAllCheckbox);

    fireEvent.click(screen.getByRole('button', { name: /Approve Selected \(6\)/i }));
    expect(mockResolveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        decision: 'approve',
        proposalIds: ['prop-1', 'prop-2', 'prop-3', 'prop-4', 'prop-5', 'prop-6'],
      }),
      expect.any(Object),
    );

    // Toggle individual item and dismiss
    const itemCheckbox = screen.getByLabelText(
      /Select proposal: Follow up with stalled applicant/i,
    );
    fireEvent.click(itemCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /Dismiss Selected \(1\)/i }));
    expect(mockResolveMutate).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'dismiss', proposalIds: ['prop-1'] }),
      expect.any(Object),
    );

    // Single dismiss button
    const dismissButtons = screen.getAllByRole('button', { name: /^Dismiss$/i });
    fireEvent.click(dismissButtons[0]);
    expect(mockResolveMutate).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'dismiss', proposalIds: ['prop-1'] }),
      expect.any(Object),
    );
  });

  it('gates manager-only proposals for reviewers without canManageRecruitment', () => {
    mockCan.mockImplementation((perm: string) => perm === 'canReviewRecruitment');

    renderPanel();

    expect(screen.getAllByRole('button', { name: /Approve & Execute/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Manager Only/i }).length).toBeGreaterThan(0);
    for (const btn of screen.getAllByRole('button', { name: /Manager Only/i })) {
      expect(btn).toBeDisabled();
    }
  });

  it('renders loading, error, empty, and failed proposal states cleanly', () => {
    mockUseQueueQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    const { rerender } = renderPanel();
    expect(screen.getByText('Hub AI Recruitment Agent')).toBeInTheDocument();

    mockUseQueueQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Queue load failed'),
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RecruitmentAgentQueuePanel onOpenApplicant={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Queue load failed')).toBeInTheDocument();

    mockUseQueueQuery.mockReturnValueOnce({
      data: { latestRun: null, proposals: [], pendingCount: 0 },
      isLoading: false,
      isError: false,
      error: null,
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RecruitmentAgentQueuePanel onOpenApplicant={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Review queue is clear')).toBeInTheDocument();

    // Switch to Executed tab while empty to cover non-pending empty state
    mockUseQueueQuery.mockReturnValueOnce({
      data: { latestRun: null, proposals: [], pendingCount: 0 },
      isLoading: false,
      isError: false,
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: /^Executed$/i }));
    expect(screen.getByText('No executed proposals found')).toBeInTheDocument();

    mockUseQueueQuery.mockReturnValueOnce({
      data: {
        latestRun: null,
        proposals: [
          {
            ...sampleProposals[0],
            status: 'failed',
            execution_error: 'Endorsement must be approved first',
          },
        ],
        pendingCount: 0,
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RecruitmentAgentQueuePanel onOpenApplicant={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Endorsement must be approved first')).toBeInTheDocument();
  });

  it('covers scan/resolve error & partial-failure callbacks, filter toggles, clipboard copy, and executed/dismissed badges', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('No clipboard'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    mockUseQueueQuery.mockReturnValue({
      data: {
        latestRun: null,
        proposals: [
          ...sampleProposals,
          {
            ...sampleProposals[0],
            id: 'prop-7',
            action_type: 'schedule_session',
            status: 'executed',
            title: 'Executed Schedule Session',
          },
          {
            ...sampleProposals[0],
            id: 'prop-8',
            action_type: 'assign_coach',
            status: 'dismissed',
            title: 'Dismissed Assign Coach',
          },
        ],
        pendingCount: 6,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderPanel();

    // Copy Viber / SMS (success + error branches)
    const copyButtons = screen.getAllByRole('button', { name: /Copy Viber \/ SMS/i });
    fireEvent.click(copyButtons[0]);
    fireEvent.click(copyButtons[0]);
    expect(writeText).toHaveBeenCalledTimes(2);

    // Scan 0 proposals + scan error
    mockRunScanMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onSuccess?.({ run: { proposals_created: 0 }, proposals: [] });
    });
    fireEvent.click(screen.getByRole('button', { name: /Scan Pipeline/i }));

    mockRunScanMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onError?.(new Error('Scan error'));
    });
    fireEvent.click(screen.getByRole('button', { name: /Scan Pipeline/i }));

    // Single approve with failed outcome + single approve error
    mockResolveMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onSuccess?.({
        outcomes: [{ proposalId: 'prop-1', status: 'failed', message: 'Gate blocked' }],
      });
      opts?.onSettled?.();
    });
    fireEvent.click(screen.getAllByRole('button', { name: /Approve & Execute/i })[0]);

    mockResolveMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onError?.(new Error('Network error'));
      opts?.onSettled?.();
    });
    fireEvent.click(screen.getAllByRole('button', { name: /Approve & Execute/i })[0]);

    // Select all -> toggle off -> select all -> batch partial failure + batch error
    const selectAll = screen.getByLabelText(/Select all 6 approvable proposals/i);
    fireEvent.click(selectAll);
    fireEvent.click(selectAll);
    fireEvent.click(selectAll);

    mockResolveMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onSuccess?.({ succeededCount: 5, failedCount: 1, outcomes: [] });
    });
    fireEvent.click(screen.getByRole('button', { name: /Approve Selected/i }));

    fireEvent.click(selectAll);
    mockResolveMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onError?.(new Error('Batch failed'));
    });
    fireEvent.click(screen.getByRole('button', { name: /Dismiss Selected/i }));

    // Switch status & category ButtonGroups
    fireEvent.click(screen.getByRole('button', { name: /^Executed$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Scheduling$/i }));
    expect(mockUseQueueQuery).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'executed', category: 'scheduling' }),
    );

    // Select scan scope focus dropdown and run scoped scan
    fireEvent.click(screen.getByRole('button', { name: /Agent Scan Focus/i }));
    fireEvent.click(screen.getByRole('option', { name: /Focus: Scheduling & Coaches/i }));
    mockRunScanMutate.mockImplementationOnce((_payload, opts) => {
      opts?.onSuccess?.({ run: { proposals_created: 1 }, proposals: [] });
    });
    fireEvent.click(screen.getByRole('button', { name: /Scan Pipeline/i }));
    expect(mockRunScanMutate).toHaveBeenLastCalledWith(
      { triggerSource: 'ui_scan', category: 'scheduling' },
      expect.any(Object),
    );
  });

  it('supports inline coach selection and clearing date/coach in scheduling proposals', () => {
    mockUseQueueQuery.mockReturnValue({
      data: {
        latestRun: {
          id: 'run-1',
          triggered_by: 'admin-1',
          trigger_source: 'ui_scan',
          scope_filters: {},
          status: 'completed',
          executive_summary: 'Summary',
          applicants_scanned: 1,
          proposals_created: 1,
          model_name: 'gemini-3.5-flash-lite',
          error_message: null,
          created_at: 'invalid-date',
          completed_at: null,
        },
        proposals: [
          {
            ...sampleProposals[2],
            id: 'prop-sched',
            proposed_payload: {
              step_number: 3,
              scheduled_at: 'not-a-date',
              assigned_reviewer_id: null,
              assigned_reviewer_name: null,
              application_ids: ['app-1'],
              applicant_names: ['Test Applicant One'],
            },
          },
        ],
        pendingCount: 1,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: /Edit Inline/i }));
    fireEvent.change(screen.getByLabelText('Session Date & Time (PHT)'), {
      target: { value: '2027-01-17T09:00' },
    });
    fireEvent.change(screen.getByLabelText('Session Date & Time (PHT)'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Unassigned/i }));
    fireEvent.click(screen.getByRole('option', { name: /Test Coach One/i }));

    fireEvent.click(screen.getByRole('button', { name: /Approve & Execute/i }));
    expect(mockResolveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        decision: 'approve',
        proposalIds: ['prop-sched'],
        editedPayloads: expect.objectContaining({
          'prop-sched': expect.objectContaining({
            assigned_reviewer_id: 'coach-1',
            assigned_reviewer_name: 'Test Coach One',
            scheduled_at: null,
          }),
        }),
      }),
      expect.any(Object),
    );
  });

  it('filters Step 2 interviewer options to same-gender OICs only', () => {
    mockUseQueueQuery.mockReturnValue({
      data: {
        latestRun: null,
        proposals: [
          {
            ...sampleProposals[0],
            id: 'prop-step2',
            category: 'scheduling',
            action_type: 'schedule_session',
            title: 'Schedule Step 2 Interview',
            proposed_payload: {
              step_number: 2,
              scheduled_at: '2027-01-03T10:30:00+08:00',
              assigned_reviewer_id: null,
              assigned_reviewer_name: null,
            },
          },
        ],
        pendingCount: 1,
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: /Edit Inline/i }));
    expect(screen.getByText('Assigned Interviewer (Same-Gender OIC)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Unassigned/i }));
    // Male applicant -> only Male OIC should appear; Prayer Coach and Female OIC must be excluded
    expect(screen.getByRole('option', { name: /Test OIC Male/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Test Coach One/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Test OIC Female/i })).not.toBeInTheDocument();
  });
});
