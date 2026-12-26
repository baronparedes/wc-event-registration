import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchEligibleOrientationApplicants } from '@/lib/domain/recruitment';

import { useEligibleOrientationApplicantsQuery } from '../useEligibleOrientationApplicantsQuery';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    fetchEligibleOrientationApplicants: vi.fn(),
  };
});

describe('useEligibleOrientationApplicantsQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches eligible orientation applicants when enabled', async () => {
    vi.mocked(fetchEligibleOrientationApplicants).mockResolvedValue([
      {
        id: 'app-1',
        full_name: 'Test Applicant',
        nickname: 'Test Nick',
        email: 'applicant@example.com',
        phone: '09171234567',
        avatar_object_key: null,
        current_step: 2,
        desired_role: 'Usher',
        confirmed_role: null,
        existingOrientationSchedule: null,
      },
    ]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useEligibleOrientationApplicantsQuery(true), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchEligibleOrientationApplicants).toHaveBeenCalledTimes(1);
    expect(result.current.data).toHaveLength(1);
  });

  it('does not fetch when disabled', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    renderHook(() => useEligibleOrientationApplicantsQuery(false), { wrapper });
    expect(fetchEligibleOrientationApplicants).not.toHaveBeenCalled();
  });
});
