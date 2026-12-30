import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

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

vi.mock('../components/ApplicantApplicationWizard', () => ({
  ApplicantApplicationWizard: ({
    onSubmit,
    onBackToGates,
  }: {
    onSubmit: (input: { first_name: string; last_name: string }) => void;
    onBackToGates: () => void;
  }) => (
    <div>
      <button
        type="button"
        onClick={() => onSubmit({ first_name: 'Test', last_name: 'Test Applicant' })}
      >
        Mock Submit
      </button>
      <button type="button" onClick={onBackToGates}>
        Mock Back
      </button>
    </div>
  ),
}));

const openConfig = {
  is_recruitment_open: true,
  eligibility_rules: {
    min_age: 18,
    max_age: 45,
    requires_glc1_completed: true,
    min_dgroup_months: 6,
  },
  vmt_registration_url: '',
  orientation_instructions: '',
  survey_questions: [],
  endorsement_questions: [],
  updated_at: '2026-12-01T00:00:00Z',
};

const activeUsher = {
  id: 'member-2',
  member_id: 'WC-202',
  is_active: true,
  first_name: 'Test',
  last_name: 'Test Applicant',
  full_name: 'Test Applicant',
  nickname: 'Test',
  email: 'test@example.com',
  phone: '09171234567',
  date_of_birth: '1992-05-10',
  role: 'Usher',
  category: 'Single',
  avatar_object_key: null,
  extra_metadata: { gender: 'Male' },
  created_at: '2022-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  has_account: true,
  notes: [],
};

describe('RecruitmentApplyPage submission callbacks', () => {
  it('handles submission success, error, reset, and back-to-gates', () => {
    const mutate = vi.fn();
    mockUsePublicRecruitmentConfigQuery.mockReturnValue({
      data: openConfig,
      isLoading: false,
      isError: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: activeUsher,
      isLoading: false,
    });
    mockUseSubmitRecruitmentApplicationMutation.mockReturnValue({
      mutate,
      isPending: false,
    });

    render(
      <MemoryRouter initialEntries={['/recruitment/apply?upgradeMemberId=member-2']}>
        <Routes>
          <Route path="/recruitment/apply" element={<RecruitmentApplyPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mock Back' }));

    mutate.mockImplementationOnce((_input, callbacks) => {
      callbacks?.onError?.(new Error('Submission failed'));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }));
    expect(mutate).toHaveBeenCalledTimes(1);

    mutate.mockImplementationOnce((_input, callbacks) => {
      callbacks?.onSuccess?.();
    });
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }));
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();

    expect(screen.getByText('Application submitted')).toBeInTheDocument();
    expect(screen.getByText(/Thank you, Test Test Applicant/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start New Application' }));
    expect(screen.getByRole('button', { name: 'Mock Submit' })).toBeInTheDocument();
  });
});
