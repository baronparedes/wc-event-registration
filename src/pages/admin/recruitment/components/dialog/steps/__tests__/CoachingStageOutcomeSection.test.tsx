import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CoachingStageOutcomeSection } from '../CoachingStageOutcomeSection';

describe('CoachingStageOutcomeSection', () => {
  it('hides Stage Outcome when !canComplete and jumps to missing field / note composer', () => {
    const onOpenNoteComposer = vi.fn();

    const { rerender } = render(
      <CoachingStageOutcomeSection
        stepNumber={2}
        isSessionScheduled={false}
        canComplete={false}
        missingDetails={['Assigned To']}
        confirmedRole="Usher"
        scheduledAtLocal=""
        reviewerId=""
        reviewerName=""
        selectedReviewerUser={null}
        isPending={false}
        onOpenNoteComposer={onOpenNoteComposer}
        onRequestSchedule={vi.fn()}
        onRequestComplete={vi.fn()}
      />,
    );

    expect(screen.queryByText(/stage outcome/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /jump to missing field/i }));

    for (const missing of [
      'Session Date & Time',
      'Recruiter Note',
      'Confirmed Ministry Role',
      'Other requirement',
    ]) {
      rerender(
        <CoachingStageOutcomeSection
          stepNumber={2}
          isSessionScheduled={false}
          canComplete={false}
          missingDetails={[missing]}
          confirmedRole="Usher"
          scheduledAtLocal=""
          reviewerId=""
          reviewerName=""
          selectedReviewerUser={null}
          isPending={false}
          onOpenNoteComposer={onOpenNoteComposer}
          onRequestSchedule={vi.fn()}
          onRequestComplete={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /jump to missing field/i }));
    }

    expect(onOpenNoteComposer).toHaveBeenCalledTimes(1);
  });
});
