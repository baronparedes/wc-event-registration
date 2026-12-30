import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useGenerateRecruitmentDraftMutation } from '../useGenerateRecruitmentDraftMutation';

const { generateRecruitmentDraftMock } = vi.hoisted(() => ({
  generateRecruitmentDraftMock: vi.fn(),
}));

vi.mock('@/lib/domain/recruitment/aiDraftApi', () => ({
  generateRecruitmentDraft: generateRecruitmentDraftMock,
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe('useGenerateRecruitmentDraftMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('invokes generateRecruitmentDraft with payload', async () => {
    const mockResponse = {
      success: true,
      draft: {
        mode: 'coaching_feedback' as const,
        feedback: 'Great progress.',
        keyPoints: ['Ready for next step'],
      },
    };
    generateRecruitmentDraftMock.mockResolvedValueOnce(mockResponse);

    const { result } = renderHook(() => useGenerateRecruitmentDraftMutation(), {
      wrapper: createWrapper(),
    });

    const response = await result.current.mutateAsync({
      applicationId: 'app-2',
      mode: 'coaching_feedback',
    });

    await waitFor(() => {
      expect(response).toEqual(mockResponse);
    });
    expect(generateRecruitmentDraftMock).toHaveBeenCalledWith({
      applicationId: 'app-2',
      mode: 'coaching_feedback',
    });
  });
});
