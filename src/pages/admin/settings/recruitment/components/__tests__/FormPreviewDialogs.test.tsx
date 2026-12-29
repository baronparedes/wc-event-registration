import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_INTERVIEW_TEMPLATE,
  DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  DEFAULT_USHER_EVALUATION_TEMPLATE,
} from '@/lib/domain/recruitment';

import { EvaluationFormPreviewDialog } from '../EvaluationFormPreviewDialog';
import { InterviewFormPreviewDialog } from '../InterviewFormPreviewDialog';

describe('EvaluationFormPreviewDialog', () => {
  it('returns null when closed', () => {
    const { container } = render(
      <EvaluationFormPreviewDialog
        isOpen={false}
        onClose={vi.fn()}
        role="Prayer Coach"
        template={DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('previews Guest Service interactive positions, ratings, live score, recommendation, and reset', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <EvaluationFormPreviewDialog
        isOpen={true}
        onClose={onClose}
        role="Usher"
        template={DEFAULT_USHER_EVALUATION_TEMPLATE}
      />,
    );

    expect(screen.getByText('Preview Mode')).toBeInTheDocument();
    // Toggle Encoder on and 10-PC checkbox + notes
    await user.click(screen.getByLabelText('Encoder'));
    await user.click(screen.getByLabelText(/10 PCs & Life Stages Listed/i));
    await user.type(screen.getByPlaceholderText(/Optional: record count/i), 'All 10 PCs');

    // Step 2: rate an item and verify live score updates
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText('TASK: ENCODER')).toBeInTheDocument();
    const fourButtons = screen.getAllByRole('button', { name: '4' });
    await user.click(fourButtons[0]);

    // Step 3: verify computed rating 4.00, override recommendation, type comments, reset, and close
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getAllByText('4.00').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /RE-Evaluate \(RE\)/i }));
    await user.type(screen.getByPlaceholderText('Preview comments...'), 'Good work');

    await user.click(screen.getByRole('button', { name: /Previous/i }));
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await user.click(screen.getByRole('button', { name: /Done Previewing/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Reset Preview/i }));
    expect(screen.getByText('To the Evaluator')).toBeInTheDocument();
  });

  it('previews Prayer Coach number metadata and NA-enabled Gospel Sharing section', async () => {
    const user = userEvent.setup();
    render(
      <EvaluationFormPreviewDialog
        isOpen={true}
        onClose={vi.fn()}
        role="Prayer Coach"
        template={DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE}
      />,
    );

    await user.type(screen.getByPlaceholderText('e.g., 2'), '2');
    await user.click(screen.getByRole('button', { name: /Criteria Rating/i }));
    const naButtons = screen.getAllByRole('button', { name: 'NA' });
    await user.click(naButtons[0]);
    expect(screen.getByText('GOSPEL SHARING')).toBeInTheDocument();
  });
});

describe('InterviewFormPreviewDialog', () => {
  it('returns null when closed', () => {
    const { container } = render(
      <InterviewFormPreviewDialog
        isOpen={false}
        onClose={vi.fn()}
        template={DEFAULT_INTERVIEW_TEMPLATE}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('walks through all 4 interview preview steps, tallies checklist, toggles role questions, and resets', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <InterviewFormPreviewDialog
        isOpen={true}
        onClose={onClose}
        template={DEFAULT_INTERVIEW_TEMPLATE}
      />,
    );

    expect(screen.getByText('Interviewer Guidance')).toBeInTheDocument();

    // Step 2: Checklist
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    const yesButtons = screen.getAllByRole('button', { name: 'Yes' });
    await user.click(yesButtons[0]);
    expect(screen.getByText(/1 Yes/i)).toBeInTheDocument();

    // Step 3: Questions + toggle role-specific questions
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    const roleToggle = screen.getByLabelText(/Include role-specific questions/i);
    await user.click(roleToggle);
    await user.click(roleToggle);
    const noteInputs = screen.getAllByPlaceholderText('Capture interview notes...');
    await user.type(noteInputs[0], 'Sample answer');

    // Step 4: Closing
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await user.click(screen.getByRole('button', { name: /^Recommended$/i }));
    await user.type(screen.getByPlaceholderText('Preview overall remarks...'), 'Ready to serve');

    await user.click(screen.getByRole('button', { name: /Previous/i }));
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    await user.click(screen.getByRole('button', { name: /Done Previewing/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Reset Preview/i }));
    expect(screen.getByText('Interviewer Guidance')).toBeInTheDocument();
  });
});
