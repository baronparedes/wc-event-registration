import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CoachingFeedbackDraftControl } from '../CoachingFeedbackDraftControl';

const mutateAsyncMock = vi.fn();
let mutationState = {
  isPending: false,
  isError: false,
  error: null as Error | null,
};

vi.mock('@/hooks/domain/recruitment/mutations/useGenerateRecruitmentDraftMutation', () => ({
  useGenerateRecruitmentDraftMutation: () => ({
    mutateAsync: mutateAsyncMock,
    ...mutationState,
  }),
}));

const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}));

describe('CoachingFeedbackDraftControl', () => {
  const onApplyFeedbackMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mutationState = { isPending: false, isError: false, error: null };
  });

  it('drafts coaching feedback with selected tone and currentNotes, then applies via Use Draft', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: {
        mode: 'coaching_feedback',
        feedback: 'Thank you for serving with warmth. Continue speaking clearly during greetings.',
        keyPoints: ['Warm welcoming demeanor', 'Clear vocal projection'],
      },
    });

    const user = userEvent.setup();

    render(
      <CoachingFeedbackDraftControl
        applicationId="app-123"
        stepNumber={5}
        outcomeIntent="complete"
        currentNotes="Very warm, speak a bit louder"
        onApplyFeedback={onApplyFeedbackMock}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Direct' }));
    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));

    await waitFor(() => {
      expect(mutateAsyncMock).toHaveBeenCalledWith({
        applicationId: 'app-123',
        mode: 'coaching_feedback',
        tone: 'direct',
        stepNumber: 5,
        outcomeIntent: 'complete',
        rawNotes: 'Very warm, speak a bit louder',
      });
    });

    expect(
      await screen.findByText(
        'Thank you for serving with warmth. Continue speaking clearly during greetings.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Warm welcoming demeanor')).toBeInTheDocument();
    expect(screen.getByText('Clear vocal projection')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /use draft/i }));

    expect(onApplyFeedbackMock).toHaveBeenCalledWith(
      'Thank you for serving with warmth. Continue speaking clearly during greetings.',
    );
    expect(toastSuccessMock).toHaveBeenCalledWith('Coaching feedback applied to notes');
  });

  it('shows error toast when draft generation fails', async () => {
    mutateAsyncMock.mockRejectedValueOnce(new Error('AI service unavailable'));
    const user = userEvent.setup();

    render(
      <CoachingFeedbackDraftControl
        applicationId="app-123"
        onApplyFeedback={onApplyFeedbackMock}
      />,
    );

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('AI service unavailable');
    });
    expect(onApplyFeedbackMock).not.toHaveBeenCalled();
  });

  it('handles unexpected draft format and pending state cleanly', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: { mode: 'applicant_nudge', viber: 'x', sms: 'x', email: { subject: 's', body: 'b' } },
    });
    const user = userEvent.setup();

    const { rerender } = render(
      <CoachingFeedbackDraftControl
        applicationId="app-123"
        onApplyFeedback={onApplyFeedbackMock}
      />,
    );

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Unexpected draft format returned');
    });

    mutateAsyncMock.mockRejectedValueOnce('unknown error');
    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Failed to draft coaching feedback');
    });

    mutationState = { ...mutationState, isPending: true };
    rerender(
      <CoachingFeedbackDraftControl
        applicationId="app-123"
        onApplyFeedback={onApplyFeedbackMock}
      />,
    );
    expect(screen.getByRole('button', { name: /drafting/i })).toBeDisabled();
  });
});
