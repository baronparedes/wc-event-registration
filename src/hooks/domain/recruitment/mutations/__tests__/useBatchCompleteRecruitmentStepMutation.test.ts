import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { batchCompleteRecruitmentStep } from '@/lib/domain/recruitment';

import { useBatchCompleteRecruitmentStepMutation } from '../useBatchCompleteRecruitmentStepMutation';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    batchCompleteRecruitmentStep: vi.fn(),
  };
});

describe('useBatchCompleteRecruitmentStepMutation', () => {
  it('calls batchCompleteRecruitmentStep and invalidates recruitment queries', async () => {
    vi.mocked(batchCompleteRecruitmentStep).mockResolvedValue({
      success: true,
      completed_count: 2,
      completed_application_ids: ['app-1', 'app-2'],
      failed: [],
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useBatchCompleteRecruitmentStepMutation(), { wrapper });

    await result.current.mutateAsync({
      step_number: 3,
      application_ids: ['app-1', 'app-2'],
    });

    expect(batchCompleteRecruitmentStep).toHaveBeenCalledWith({
      step_number: 3,
      application_ids: ['app-1', 'app-2'],
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(10));
  });
});
