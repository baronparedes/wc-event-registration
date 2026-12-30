import { beforeEach, describe, expect, it, vi } from 'vitest';

import { generateRecruitmentBrief } from '../aiBriefApi';
import { generateRecruitmentDraft } from '../aiDraftApi';

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  createEdgeFunctionCaller: () => invokeMock,
}));

describe('Recruitment AI APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generateRecruitmentBrief returns RecruitmentBriefResult on success and throws on error', async () => {
    const mockBrief = {
      mode: 'interview_prep' as const,
      summary: 'Strong ministry background.',
      highlights: ['Completed GLC 1'],
      surveyGapsToClarify: [],
      suggestedQuestions: ['Tell us about your DGroup.'],
      watchouts: [],
      generatedAt: '2026-12-30T00:00:00Z',
    };

    invokeMock.mockResolvedValueOnce({
      success: true,
      brief: mockBrief,
      cached: true,
      isStale: true,
    });
    const result = await generateRecruitmentBrief({
      applicationId: 'app-1',
      mode: 'interview_prep',
    });
    expect(result).toEqual({
      brief: mockBrief,
      cached: true,
      isStale: true,
    });

    invokeMock.mockResolvedValueOnce({ success: true, brief: null, cached: false, isStale: false });
    const readOnlyResult = await generateRecruitmentBrief({
      applicationId: 'app-1',
      mode: 'interview_prep',
      readOnly: true,
    });
    expect(readOnlyResult).toEqual({
      brief: null,
      cached: false,
      isStale: false,
    });

    invokeMock.mockResolvedValueOnce({ success: true, brief: null });
    await expect(
      generateRecruitmentBrief({ applicationId: 'app-1', mode: 'interview_prep' }),
    ).rejects.toThrow('Failed to generate Hub AI recruitment brief');

    invokeMock.mockResolvedValueOnce({ success: false, error: 'Rate limited' });
    await expect(
      generateRecruitmentBrief({ applicationId: 'app-1', mode: 'interview_prep' }),
    ).rejects.toThrow('Rate limited');

    invokeMock.mockResolvedValueOnce({ success: false });
    await expect(
      generateRecruitmentBrief({ applicationId: 'app-1', mode: 'interview_prep' }),
    ).rejects.toThrow('Failed to generate Hub AI recruitment brief');
  });

  it('generateRecruitmentDraft returns draft on success and throws on error', async () => {
    const mockResponse = {
      success: true,
      draft: {
        mode: 'coaching_feedback' as const,
        feedback: 'Warm and welcoming attitude during observation.',
        keyPoints: ['Punctual', 'Engaged'],
      },
    };

    invokeMock.mockResolvedValueOnce(mockResponse);
    const result = await generateRecruitmentDraft({
      applicationId: 'app-1',
      mode: 'coaching_feedback',
      tone: 'encouraging',
    });
    expect(result).toEqual(mockResponse);

    invokeMock.mockResolvedValueOnce({ success: false, error: 'AI unavailable' });
    await expect(
      generateRecruitmentDraft({ applicationId: 'app-1', mode: 'coaching_feedback' }),
    ).rejects.toThrow('AI unavailable');

    invokeMock.mockResolvedValueOnce({ success: false });
    await expect(
      generateRecruitmentDraft({ applicationId: 'app-1', mode: 'coaching_feedback' }),
    ).rejects.toThrow('Failed to generate recruitment draft');
  });
});
