import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MEMBER_ACTIVE_REACTIVATION_QUERY_KEY } from '@/hooks/domain/recruitment/queries/useMemberActiveReactivationQuery';
import { type RecruitmentStep1Input, submitRecruitmentApplication } from '@/lib/domain/recruitment';

import { useSubmitRecruitmentApplicationMutation } from '../useSubmitRecruitmentApplicationMutation';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    submitRecruitmentApplication: vi.fn(),
  };
});

const baseInput = {
  email: 'test.applicant@example.com',
  first_name: 'Test',
  last_name: 'Test Applicant',
  nickname: 'Test',
  phone: '09171234567',
  date_of_birth: '1992-05-10',
  gender: 'Male',
  life_stage: 'Single',
  desired_role: 'Prayer Coach',
  personal_details: { occupation: 'Engineer' },
  emergency_contact: { name: 'Test Contact', phone: '09171112222', relation: 'Sibling' },
  application_history: { is_first_time_applicant: true },
  spiritual_background: {
    ccf_member_since: '2020 Jan',
    glc1_status: 'Completed',
    glc2_status: 'None',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2020 Jan',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09172223333',
    is_dgroup_leader: false,
  },
  survey_answers: {},
  applicant_attested: true,
} as RecruitmentStep1Input;

describe('useSubmitRecruitmentApplicationMutation', () => {
  it('invalidates admin, applicant, and member active reactivation queries on dual-role submit', async () => {
    vi.mocked(submitRecruitmentApplication).mockResolvedValue({
      success: true,
      application_id: 'app-1',
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useSubmitRecruitmentApplicationMutation(), { wrapper });

    await result.current.mutateAsync({
      ...baseInput,
      upgrading_user_id: '22222222-2222-4222-8222-222222222222',
    });

    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(3));
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: MEMBER_ACTIVE_REACTIVATION_QUERY_KEY('22222222-2222-4222-8222-222222222222'),
    });
  });

  it('invalidates only admin and applicant queries for new applicants', async () => {
    vi.mocked(submitRecruitmentApplication).mockResolvedValue({
      success: true,
      application_id: 'app-2',
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useSubmitRecruitmentApplicationMutation(), { wrapper });

    await result.current.mutateAsync(baseInput);

    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(2));
  });
});
