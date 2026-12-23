import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { startMemberReactivation } from '@/lib/domain/recruitment';

import { useStartMemberReactivationMutation } from '../useStartMemberReactivationMutation';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    startMemberReactivation: vi.fn(),
  };
});

describe('useStartMemberReactivationMutation', () => {
  it('calls startMemberReactivation and invalidates member and recruitment queries', async () => {
    vi.mocked(startMemberReactivation).mockResolvedValue({
      success: true,
      mode: 'orientation',
      application_id: 'app-1',
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useStartMemberReactivationMutation(), { wrapper });

    await result.current.mutateAsync({ user_id: 'user-1', mode: 'orientation' });

    expect(startMemberReactivation).toHaveBeenCalledWith({
      user_id: 'user-1',
      mode: 'orientation',
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(5));
  });
});
