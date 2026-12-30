import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_ROUTE_DEFINITIONS } from '@/config/constants/routes';

import { RecruitmentApplyPage } from '../index';

const {
  mockUsePublicRecruitmentConfigQuery,
  mockUseSubmitRecruitmentApplicationMutation,
  mockUseAdminMemberQuery,
} = vi.hoisted(() => ({
  mockUsePublicRecruitmentConfigQuery: vi.fn(),
  mockUseSubmitRecruitmentApplicationMutation: vi.fn(),
  mockUseAdminMemberQuery: vi.fn(),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  usePublicRecruitmentConfigQuery: (...args: unknown[]) =>
    mockUsePublicRecruitmentConfigQuery(...args),
  useSubmitRecruitmentApplicationMutation: () => mockUseSubmitRecruitmentApplicationMutation(),
}));

vi.mock('@/hooks/domain/members', () => ({
  useAdminMemberQuery: (...args: unknown[]) => mockUseAdminMemberQuery(...args),
  useMemberAvatarQuery: () => ({ data: undefined }),
}));

function renderPage(initialEntry = '/recruitment/apply') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/recruitment/apply" element={<RecruitmentApplyPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const openRecruitmentConfig = {
  is_recruitment_open: true,
  eligibility_rules: {
    min_age: 18,
    max_age: 45,
    requires_glc1_completed: true,
    min_dgroup_months: 6,
  },
  vmt_registration_url: 'https://example.com/vmt',
  orientation_instructions: 'Attend the scheduled orientation.',
  survey_questions: [
    {
      field_key: 'survey_q1',
      label: 'Test doctrinal statement',
      field_type: 'radio' as const,
      is_required: true,
      is_active: true,
      options: [
        { label: 'True', value: 'true' },
        { label: 'False', value: 'false' },
      ],
    },
  ],
};

describe('RecruitmentApplyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAdminMemberQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
    });
    mockUseSubmitRecruitmentApplicationMutation.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    });
  });

  it('protects the recruitmentApply route with canSubmitRecruitmentApplication', () => {
    const routeDef = APP_ROUTE_DEFINITIONS.find((route) => route.key === 'recruitmentApply');
    expect(routeDef?.requiredPermission).toBe('canSubmitRecruitmentApplication');
  });

  it('shows the closed state when recruitment is not open', () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: { ...openRecruitmentConfig, is_recruitment_open: false },
      isLoading: false,
      isError: false,
    });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Applications are closed' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Before you apply' })).not.toBeInTheDocument();
    expect(mockUsePublicRecruitmentConfigQuery).toHaveBeenCalledWith(true);
  });

  it('shows loading placeholders while recruitment configuration loads', () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    });

    renderPage();

    expect(screen.queryByRole('heading', { name: 'Before you apply' })).not.toBeInTheDocument();
  });

  it('shows the configuration error message or its fallback', () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
      error: new Error('Test config unavailable'),
    });

    const { unmount } = renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent('Test config unavailable');
    unmount();

    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
      error: undefined,
    });
    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Recruitment application settings are unavailable.',
    );
  });

  it('shows the pre-qualification gates when recruitment is open', async () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: openRecruitmentConfig,
      isLoading: false,
      isError: false,
    });

    renderPage();

    expect(screen.getByRole('heading', { name: 'Before you apply' })).toBeInTheDocument();
    expect(screen.getByText('Prayer Coach')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/I have read and understood the roles/i));
    fireEvent.click(
      screen.getByLabelText("I confirm that I have completed CCF's GLC Level 1 (Book 1 to 4)."),
    );
    fireEvent.click(screen.getByLabelText('I confirm that I can commit for 4 Services.'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('heading', { name: 'Step 2: Data Privacy and Liability Waiver' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Read the privacy policy' })).toBeInTheDocument();
    expect(mockUsePublicRecruitmentConfigQuery).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('Please review the eligibility checks above before continuing.'),
    ).toBeInTheDocument();
  });

  it('shows reactivation banner when reactivateMemberId matches a deactivated member', () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: openRecruitmentConfig,
      isLoading: false,
      isError: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        id: 'member-1',
        member_id: 'WC-101',
        is_active: false,
        first_name: 'Test Jane',
        last_name: 'Test Doe',
        full_name: 'Test Jane Doe',
        nickname: 'Test Janie',
        email: 'jane@example.com',
        phone: '09171234567',
        date_of_birth: '1992-05-10',
        role: 'Usher',
        category: 'Single',
        avatar_object_key: 'avatars/members/member-1.jpg',
        extra_metadata: {
          gender: 'Female',
          occupation: 'Designer',
          dgroup_status: 'leader',
          dgroup_leader: 'Leader Name',
          dgroup_leader_email: 'leader@example.com',
          dgroup_leader_contact: '09179999999',
          dgroup_member_since: '2022 Jan',
        },
        created_at: '2022-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        has_account: true,
        notes: [],
      },
      isLoading: false,
    });

    renderPage('/recruitment/apply?reactivateMemberId=member-1');

    expect(screen.getByText('Member Reactivation Application')).toBeInTheDocument();
    expect(
      screen.getByText(/Pre-filled from Test Jane Doe's existing member profile/i),
    ).toBeInTheDocument();
  });

  it('shows dual role banner, skips pre-gate, and allows submission when recruitment is closed for upgradeMemberId', () => {
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: { ...openRecruitmentConfig, is_recruitment_open: false },
      isLoading: false,
      isError: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        id: 'member-2',
        member_id: 'WC-202',
        is_active: true,
        first_name: 'Test Marco',
        last_name: 'Test Cruz',
        full_name: 'Test Marco Cruz',
        nickname: 'Test Marco',
        email: 'marco@example.com',
        phone: '09171234567',
        date_of_birth: '1992-05-10',
        role: 'Usher',
        category: 'Single',
        avatar_object_key: 'avatars/members/member-2.jpg',
        extra_metadata: {
          gender: 'Male',
          occupation: 'Engineer',
          dgroup_status: 'member',
          dgroup_leader: 'Leader Name',
          dgroup_leader_email: 'leader@example.com',
          dgroup_leader_contact: '09179999999',
          dgroup_member_since: '2022 Jan',
        },
        created_at: '2022-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        has_account: true,
        notes: [],
      },
      isLoading: false,
    });

    renderPage('/recruitment/apply?upgradeMemberId=member-2');

    expect(screen.getByText('Dual Role Application (Prayer Coach)')).toBeInTheDocument();
    expect(screen.getByText(/Target dual role: Usher \/ Prayer Coach/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Personal and Work Information' })).toBeVisible();
  });
});
