import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  DeploymentHandoffBrief,
  EvaluationPrepBrief,
  InterviewPrepBrief,
  RecruitmentBrief,
  RecruitmentBriefResult,
} from '@/lib/domain/recruitment/aiBriefApi';
import * as aiBriefApi from '@/lib/domain/recruitment/aiBriefApi';

import { RecruitmentAiBriefCard } from '../RecruitmentAiBriefCard';

vi.mock('@/lib/domain/recruitment/aiBriefApi', () => ({
  generateRecruitmentBrief: vi.fn(),
}));

const APPLICATION_ID = '11111111-1111-4111-8111-111111111111';

const mockInterviewBrief: InterviewPrepBrief = {
  mode: 'interview_prep',
  summary: 'The applicant shows strong DGroup commitment and one survey gap to clarify.',
  highlights: ['Consistent DGroup member for 2 years', 'Completed GLC 1'],
  surveyGapsToClarify: [
    {
      topic: 'Salvation by Grace',
      questionRef: 'Q1 (q_salvation)',
      guidance: 'Walk through Ephesians 2:8-9 gently during the interview.',
    },
  ],
  suggestedQuestions: ['What drew you to serve as a Prayer Coach?'],
  watchouts: ['Verify Sunday 9:00 AM schedule availability.'],
  generatedAt: '2026-12-30T06:00:00.000Z',
};

const mockEvaluationBrief: EvaluationPrepBrief = {
  mode: 'evaluation_prep',
  summary: 'The applicant had a strong interview and positive observation notes.',
  strengths: ['Warm pastoral presence', 'Clear gospel articulation'],
  areasToObserve: ['Pacing during high-volume prayer requests'],
  suggestedFocusPoints: ['Observe live prayer ministry handoff'],
  readinessSignal: 'strong',
  generatedAt: '2026-12-30T06:00:00.000Z',
};

const mockDeploymentBrief: DeploymentHandoffBrief = {
  mode: 'deployment_handoff',
  summary: 'The applicant passed evaluation and is ready for 9:00 AM Sunday deployment.',
  roleFitNotes: ['Confirmed as Prayer Coach for 9:00 AM service'],
  onboardingHighlights: ['Completed orientation and operations onboarding'],
  followUpItems: ['Pair with veteran Prayer Coach for first two Sundays'],
  generatedAt: '2026-12-30T06:00:00.000Z',
};

function wrapBriefResult(
  brief: RecruitmentBrief | null,
  overrides?: Partial<Omit<RecruitmentBriefResult, 'brief'>>,
): RecruitmentBriefResult {
  return {
    brief,
    cached: overrides?.cached ?? false,
    isStale: overrides?.isStale ?? false,
  };
}

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('RecruitmentAiBriefCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders idle state and does not fetch automatically', () => {
    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" />,
    );

    expect(screen.getByText('Interview Prep Brief')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate with hub ai/i })).toBeInTheDocument();
    expect(aiBriefApi.generateRecruitmentBrief).not.toHaveBeenCalled();
  });

  it('generates and renders interview_prep brief on click', async () => {
    const user = userEvent.setup();
    vi.mocked(aiBriefApi.generateRecruitmentBrief).mockResolvedValueOnce(
      wrapBriefResult(mockInterviewBrief),
    );

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" />,
    );

    await user.click(screen.getByRole('button', { name: /generate with hub ai/i }));

    await waitFor(() => {
      expect(screen.getByText(mockInterviewBrief.summary)).toBeInTheDocument();
    });

    expect(aiBriefApi.generateRecruitmentBrief).toHaveBeenCalledWith({
      applicationId: APPLICATION_ID,
      mode: 'interview_prep',
    });
    expect(screen.getByText('Consistent DGroup member for 2 years')).toBeInTheDocument();
    expect(screen.getByText('Salvation by Grace')).toBeInTheDocument();
    expect(screen.getByText('Q1 (q_salvation)')).toBeInTheDocument();
    expect(screen.getByText('What drew you to serve as a Prayer Coach?')).toBeInTheDocument();
    expect(screen.getByText('Verify Sunday 9:00 AM schedule availability.')).toBeInTheDocument();
    expect(screen.getByText('Hub AI-assisted summary — human review required')).toBeInTheDocument();
  });

  it('auto-loads the brief when autoLoad is true without clicking Generate', async () => {
    vi.mocked(aiBriefApi.generateRecruitmentBrief).mockResolvedValueOnce(
      wrapBriefResult(mockInterviewBrief, { cached: true }),
    );

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" autoLoad />,
    );

    await waitFor(() => {
      expect(screen.getByText(mockInterviewBrief.summary)).toBeInTheDocument();
    });

    expect(aiBriefApi.generateRecruitmentBrief).toHaveBeenCalledWith({
      applicationId: APPLICATION_ID,
      mode: 'interview_prep',
    });
    expect(screen.queryByText('New updates available')).not.toBeInTheDocument();
  });

  it('displays the staleness badge when isStale is true', async () => {
    vi.mocked(aiBriefApi.generateRecruitmentBrief).mockResolvedValueOnce(
      wrapBriefResult(mockInterviewBrief, { cached: true, isStale: true }),
    );

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" autoLoad />,
    );

    await waitFor(() => {
      expect(screen.getByText(mockInterviewBrief.summary)).toBeInTheDocument();
    });

    expect(screen.getByText('New updates available')).toBeInTheDocument();
  });

  it('generates and renders evaluation_prep brief with readiness signal badge', async () => {
    const user = userEvent.setup();
    vi.mocked(aiBriefApi.generateRecruitmentBrief).mockResolvedValueOnce(
      wrapBriefResult(mockEvaluationBrief),
    );

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="evaluation_prep" />,
    );

    await user.click(screen.getByRole('button', { name: /generate with hub ai/i }));

    await waitFor(() => {
      expect(screen.getByText(mockEvaluationBrief.summary)).toBeInTheDocument();
    });

    expect(screen.getByText('Strong Readiness')).toBeInTheDocument();
    expect(screen.getByText('Warm pastoral presence')).toBeInTheDocument();
    expect(screen.getByText('Pacing during high-volume prayer requests')).toBeInTheDocument();
    expect(screen.getByText('Observe live prayer ministry handoff')).toBeInTheDocument();
  });

  it('generates and renders deployment_handoff brief', async () => {
    const user = userEvent.setup();
    vi.mocked(aiBriefApi.generateRecruitmentBrief).mockResolvedValueOnce(
      wrapBriefResult(mockDeploymentBrief),
    );

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="deployment_handoff" />,
    );

    await user.click(screen.getByRole('button', { name: /generate with hub ai/i }));

    await waitFor(() => {
      expect(screen.getByText(mockDeploymentBrief.summary)).toBeInTheDocument();
    });

    expect(screen.getByText('Confirmed as Prayer Coach for 9:00 AM service')).toBeInTheDocument();
    expect(screen.getByText('Completed orientation and operations onboarding')).toBeInTheDocument();
    expect(
      screen.getByText('Pair with veteran Prayer Coach for first two Sundays'),
    ).toBeInTheDocument();
  });

  it('shows error state and retries when clicking Retry', async () => {
    const user = userEvent.setup();
    vi.mocked(aiBriefApi.generateRecruitmentBrief)
      .mockRejectedValueOnce(new Error('AI service unavailable'))
      .mockResolvedValueOnce(wrapBriefResult(mockInterviewBrief));

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" />,
    );

    await user.click(screen.getByRole('button', { name: /generate with hub ai/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('AI service unavailable');
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(mockInterviewBrief.summary)).toBeInTheDocument();
    });
    expect(aiBriefApi.generateRecruitmentBrief).toHaveBeenCalledTimes(2);
  });

  it('refreshes the brief with forceRefresh: true when clicking Refresh', async () => {
    const user = userEvent.setup();
    const updatedBrief: InterviewPrepBrief = {
      ...mockInterviewBrief,
      summary: 'Refreshed interview prep summary.',
    };

    vi.mocked(aiBriefApi.generateRecruitmentBrief)
      .mockResolvedValueOnce(wrapBriefResult(mockInterviewBrief, { cached: true, isStale: true }))
      .mockResolvedValueOnce(wrapBriefResult(updatedBrief, { cached: false, isStale: false }));

    renderWithQueryClient(
      <RecruitmentAiBriefCard applicationId={APPLICATION_ID} mode="interview_prep" />,
    );

    await user.click(screen.getByRole('button', { name: /generate with hub ai/i }));

    await waitFor(() => {
      expect(screen.getByText(mockInterviewBrief.summary)).toBeInTheDocument();
    });
    expect(screen.getByText('New updates available')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /refresh hub ai brief/i }));

    await waitFor(() => {
      expect(screen.getByText('Refreshed interview prep summary.')).toBeInTheDocument();
    });
    expect(aiBriefApi.generateRecruitmentBrief).toHaveBeenCalledTimes(2);
    expect(aiBriefApi.generateRecruitmentBrief).toHaveBeenNthCalledWith(2, {
      applicationId: APPLICATION_ID,
      mode: 'interview_prep',
      forceRefresh: true,
    });
    expect(screen.queryByText('New updates available')).not.toBeInTheDocument();
  });

  it('toggles collapse and expand state from the header button', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <RecruitmentAiBriefCard
        applicationId={APPLICATION_ID}
        mode="interview_prep"
        defaultExpanded={false}
      />,
    );

    const expandButton = screen.getByRole('button', { name: /expand hub ai brief/i });
    expect(expandButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /generate with hub ai/i })).not.toBeInTheDocument();

    await user.click(expandButton);
    expect(screen.getByRole('button', { name: /collapse hub ai brief/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: /generate with hub ai/i })).toBeInTheDocument();
  });
});
