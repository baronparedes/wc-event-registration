import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OverrideEndorsementDialog,
  OverrideEndorsementFormContent,
} from '../OverrideEndorsementDialog';

const mockSubmitMutateAsync = vi.fn();

vi.mock('@/hooks/domain/approvals', () => ({
  useSubmitApprovalDecisionMutation: () => ({
    mutateAsync: mockSubmitMutateAsync,
    isPending: false,
  }),
}));

const defaultSettings = {
  endorsement_questions: [
    {
      id: 'q1',
      field_key: 'leader_full_name',
      label: 'DGroup Leader Full Name',
      field_type: 'text',
      is_required: true,
      is_active: true,
      display_order: 1,
      options: [],
    },
    {
      id: 'q2',
      field_key: 'disciple_dgroup_since',
      label: 'Disciple DGroup Member Since',
      field_type: 'text',
      is_required: false,
      is_active: true,
      display_order: 2,
      options: [],
    },
    {
      id: 'q3',
      field_key: 'recommendation_decision',
      label: 'Recommendation',
      field_type: 'radio',
      is_required: true,
      is_active: true,
      display_order: 3,
      options: [
        { label: 'Highly Recommended', value: 'Highly Recommended' },
        { label: 'Not Recommended', value: 'Not Recommended' },
      ],
    },
    {
      id: 'q4',
      field_key: 'leader_attestation_statement',
      label: 'Attestation',
      field_type: 'radio',
      is_required: true,
      is_active: true,
      display_order: 4,
      options: [{ label: 'I Attest', value: 'I Attest' }],
    },
  ],
};

const mockUseRecruitmentSettingsQuery = vi.fn(() => ({
  data: defaultSettings as typeof defaultSettings | undefined,
  isLoading: false,
  isError: false,
}));

vi.mock('@/hooks/domain/recruitment/queries/useRecruitmentSettingsQuery', () => ({
  useRecruitmentSettingsQuery: () => mockUseRecruitmentSettingsQuery(),
}));

function renderDialog(props?: Partial<React.ComponentProps<typeof OverrideEndorsementDialog>>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <OverrideEndorsementDialog
        open={true}
        onClose={vi.fn()}
        approvalId="appr-123"
        applicantName="Test Timothy Paul"
        leaderName="Test Barnabas Leader"
        leaderEmail="barnabas@example.com"
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe('OverrideEndorsementDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmitMutateAsync.mockResolvedValue({ success: true });
    mockUseRecruitmentSettingsQuery.mockReturnValue({
      data: defaultSettings,
      isLoading: false,
      isError: false,
    });
  });

  it('renders loading spinner while recruitment settings are loading', () => {
    mockUseRecruitmentSettingsQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    });

    renderDialog();
    expect(screen.getByText('Override DGroup Endorsement')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Override & Endorse/i })).not.toBeInTheDocument();
  });

  it('renders unavailable error banner when settings fail to load', () => {
    mockUseRecruitmentSettingsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    });

    renderDialog();
    expect(screen.getByText('Endorsement Questionnaire Unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Close$/i })).toBeInTheDocument();
  });

  it('renders warning banner, pre-fills leader name, validates required fields, and clears override reason error', async () => {
    const user = userEvent.setup();
    renderDialog();

    expect(
      screen.getByText(/Admin Override — Filling Out on Leader’s Behalf/i),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('Test Barnabas Leader')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Override & Endorse/i }));

    expect(mockSubmitMutateAsync).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Please provide an override reason explaining why you are submitting/i),
    ).toBeInTheDocument();

    const jumpButton = screen.getByRole('button', { name: /Jump to first error/i });
    await user.click(jumpButton);

    await user.type(screen.getByLabelText(/Override Reason \/ Decision Notes/i), 'Verbal ok');
    expect(
      screen.queryByText(/Please provide an override reason explaining why you are submitting/i),
    ).not.toBeInTheDocument();
  });

  it('blocks submit when questionnaire is valid but override reason is empty', async () => {
    const user = userEvent.setup();
    renderDialog({ leaderName: null, leaderEmail: null });

    await user.type(screen.getByLabelText(/DGroup Leader Full Name/i), 'Test Leader');
    await user.click(screen.getByLabelText('Highly Recommended'));
    await user.click(screen.getByLabelText('I Attest'));

    await user.click(screen.getByRole('button', { name: /Override & Endorse/i }));
    expect(mockSubmitMutateAsync).not.toHaveBeenCalled();
  });

  it('submits validated attestation answers including month-year field and override reason when endorsing', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    renderDialog({ onClose, onSuccess });

    const monthInput = screen.getByLabelText(/Disciple DGroup Member Since/i);
    fireEvent.change(monthInput, { target: { value: '2023-05' } });

    await user.click(screen.getByLabelText('Highly Recommended'));
    await user.click(screen.getByLabelText('I Attest'));
    await user.type(
      screen.getByLabelText(/Override Reason \/ Decision Notes/i),
      'Leader sent endorsement via Viber',
    );
    await user.click(screen.getByRole('button', { name: /Override & Endorse/i }));

    await waitFor(() => {
      expect(mockSubmitMutateAsync).toHaveBeenCalledWith({
        approval_id: 'appr-123',
        decision: 'approved',
        notes: 'Leader sent endorsement via Viber',
        attestation_answers: {
          leader_full_name: 'Test Barnabas Leader',
          disciple_dgroup_since: '2023 May',
          recommendation_decision: 'Highly Recommended',
          leader_attestation_statement: 'I Attest',
        },
      });
    });

    expect(onSuccess).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('submits decline override and handles submission errors gracefully', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockSubmitMutateAsync.mockRejectedValueOnce(new Error('Permission denied'));
    renderDialog({ onClose });

    await user.click(screen.getByLabelText('Not Recommended'));
    await user.click(screen.getByLabelText('I Attest'));
    await user.type(
      screen.getByLabelText(/Override Reason \/ Decision Notes/i),
      'Leader declined via phone call',
    );

    await user.click(screen.getByRole('button', { name: /Override & Decline/i }));
    await waitFor(() => {
      expect(mockSubmitMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          approval_id: 'appr-123',
          decision: 'rejected',
          notes: 'Leader declined via phone call',
        }),
      );
    });
    expect(onClose).not.toHaveBeenCalled();

    mockSubmitMutateAsync.mockResolvedValueOnce({ success: true });
    await user.click(screen.getByRole('button', { name: /Override & Decline/i }));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('renders OverrideEndorsementFormContent in full-page layout without Dialog wrappers', () => {
    const onClose = vi.fn();
    render(
      <OverrideEndorsementFormContent
        approvalId="appr-123"
        applicationId="app-123"
        applicantName="Test Applicant"
        leaderName="Test Leader"
        leaderEmail="leader@example.com"
        questions={[
          {
            id: 'q1',
            field_key: 'leader_full_name',
            label: 'DGroup Leader Full Name',
            field_type: 'text',
            is_required: true,
            is_active: true,
            display_order: 1,
            options: [],
          },
        ]}
        onClose={onClose}
        layout="page"
      />,
    );

    expect(screen.getByRole('button', { name: /Override & Endorse/i })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
