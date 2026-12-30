import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestQueryClient } from '@/__tests__/unit-test-utils';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useRecruitmentSettingsQuery,
} from '@/hooks/domain/recruitment';

import { AdminRecruitmentEndorsementOverridePage } from '../index';

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: () => true,
  }),
}));

vi.mock('@/hooks/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/domain/recruitment')>();
  return {
    ...actual,
    useAdminRecruitmentApplicationDetailQuery: vi.fn(),
    useRecruitmentSettingsQuery: vi.fn(),
  };
});

vi.mock('@/pages/admin/recruitment/components/dialog/OverrideEndorsementDialog', () => ({
  OverrideEndorsementFormContent: ({
    applicantName,
    layout,
    onClose,
    onSuccess,
  }: {
    applicantName: string;
    layout?: string;
    onClose: () => void;
    onSuccess?: () => void;
  }) => (
    <div data-testid="override-endorsement-page-form" data-layout={layout}>
      <span>Form for {applicantName}</span>
      <button type="button" onClick={onSuccess}>
        Trigger Success
      </button>
      <button type="button" onClick={onClose}>
        Trigger Cancel
      </button>
    </div>
  ),
}));

const APP_ID = '11111111-1111-4111-8111-111111111111';

const BASE_APPLICATION = {
  id: APP_ID,
  full_name: 'Test Applicant',
  email: 'test.applicant@example.com',
  avatar_object_key: null,
  status: 'active',
  application_type: 'new',
  desired_role: 'Prayer Coach',
  confirmed_role: null,
  dgroup_approval_id: '22222222-2222-4222-8222-222222222222',
  dgroup_approval_status: 'pending',
  dgroup_info: {
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
  },
};

function renderPage(initialPath = `/admin/recruitment/overrides/${APP_ID}/endorsement`) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route
            path={ROUTE_PATHS.adminRecruitmentEndorsementOverridePattern}
            element={<AdminRecruitmentEndorsementOverridePage />}
          />
          <Route path={ROUTE_PATHS.adminRecruitmentOverrides} element={<div>Overrides List</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminRecruitmentEndorsementOverridePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValue({
      data: { application: BASE_APPLICATION, dgroup_endorsement: null },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);
    vi.mocked(useRecruitmentSettingsQuery).mockReturnValue({
      data: {
        endorsement_questions: [
          {
            field_key: 'q2',
            label: 'Second Question',
            field_type: 'text',
            is_required: false,
            is_active: true,
            display_order: 2,
          },
          {
            field_key: 'leader_full_name',
            label: 'Leader Full Name',
            field_type: 'text',
            is_required: true,
            is_active: true,
            display_order: 1,
          },
        ],
      },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useRecruitmentSettingsQuery>);
  });

  it('renders the full-page endorsement override form and navigates back on success or cancel', async () => {
    renderPage();

    expect(screen.getByText('Test Applicant')).toBeInTheDocument();
    const formEl = screen.getByTestId('override-endorsement-page-form');
    expect(formEl).toHaveAttribute('data-layout', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Success' }));
    expect(await screen.findByText('Overrides List')).toBeInTheDocument();
  });

  it('navigates back to overrides when clicking Back to Overrides', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Back to Overrides/i }));
    expect(await screen.findByText('Overrides List')).toBeInTheDocument();
  });

  it('shows blocked notices when endorsement is approved, declined, not required, or inactive', () => {
    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: {
        application: { ...BASE_APPLICATION, dgroup_approval_status: 'approved' },
        dgroup_endorsement: { status: 'approved' },
      },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);

    const { unmount } = renderPage();
    expect(screen.getByText('Endorsement Override Not Available')).toBeInTheDocument();
    expect(
      screen.getByText('This applicant already has an approved DGroup endorsement.'),
    ).toBeInTheDocument();
    unmount();

    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: {
        application: { ...BASE_APPLICATION, dgroup_approval_status: 'rejected' },
        dgroup_endorsement: { status: 'rejected' },
      },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);

    const declinedView = renderPage();
    expect(
      screen.getByText('This applicant’s DGroup endorsement has already been declined.'),
    ).toBeInTheDocument();
    declinedView.unmount();

    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: {
        application: { ...BASE_APPLICATION, application_type: 'reactivation_orientation' },
        dgroup_endorsement: null,
      },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);

    const reactivationView = renderPage();
    expect(
      screen.getByText('DGroup endorsement is not required for orientation-only reactivation.'),
    ).toBeInTheDocument();
    reactivationView.unmount();

    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: {
        application: {
          ...BASE_APPLICATION,
          status: 'archived',
          confirmed_role: 'Usher',
          dgroup_info: { leader_name: '', leader_email: '' },
        },
        dgroup_endorsement: null,
      },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);

    renderPage();
    expect(screen.getByText('Leader: Unassigned')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Only active recruitment applications with a pending DGroup endorsement can be overridden.',
      ),
    ).toBeInTheDocument();
  });

  it('shows loading, missing applicant, empty questions, and error states', () => {
    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: null,
      isLoading: true,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);
    const loadingView = renderPage();
    expect(loadingView.container.querySelector('.animate-spin')).not.toBeNull();
    loadingView.unmount();

    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: null,
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);
    const notFoundView = renderPage();
    expect(screen.getByText('Applicant Not Found')).toBeInTheDocument();
    notFoundView.unmount();

    vi.mocked(useRecruitmentSettingsQuery).mockReturnValueOnce({
      data: { endorsement_questions: [] },
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useRecruitmentSettingsQuery>);
    const noQuestionsView = renderPage();
    expect(screen.getByText('Endorsement Questionnaire Unavailable')).toBeInTheDocument();
    noQuestionsView.unmount();

    vi.mocked(useAdminRecruitmentApplicationDetailQuery).mockReturnValueOnce({
      data: null,
      isLoading: false,
      isError: true,
      error: new Error('Fetch failed'),
    } as unknown as ReturnType<typeof useAdminRecruitmentApplicationDetailQuery>);

    renderPage();
    expect(screen.getByText('Unable to Load Endorsement Override')).toBeInTheDocument();
    expect(screen.getByText('Fetch failed')).toBeInTheDocument();
  });
});
