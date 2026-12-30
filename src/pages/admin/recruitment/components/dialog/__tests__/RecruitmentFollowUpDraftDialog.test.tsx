import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecruitmentFollowUpDraftDialog } from '../RecruitmentFollowUpDraftDialog';

const mutateAsyncMock = vi.fn();
const resetMock = vi.fn();
let mutationState = {
  isPending: false,
  isError: false,
  error: null as Error | null,
};

vi.mock('@/hooks/domain/recruitment/mutations/useGenerateRecruitmentDraftMutation', () => ({
  useGenerateRecruitmentDraftMutation: () => ({
    mutateAsync: mutateAsyncMock,
    reset: resetMock,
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

describe('RecruitmentFollowUpDraftDialog', () => {
  const onCloseMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mutationState = { isPending: false, isError: false, error: null };
  });

  it('generates applicant nudge draft, hydrates placeholders, switches channels, and exposes deep links', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: {
        mode: 'applicant_nudge',
        viber: 'Hi {{applicant_name}}, checking in on your Observation schedule!',
        sms: 'Hi {{applicant_name}}, quick reminder for Observation.',
        email: {
          subject: 'Observation Follow-Up for {{applicant_name}}',
          body: 'Hello {{applicant_name}}, let us know your available Sunday.',
        },
      },
    });

    const user = userEvent.setup();

    render(
      <RecruitmentFollowUpDraftDialog
        isOpen={true}
        onClose={onCloseMock}
        applicationId="app-123"
        mode="applicant_nudge"
        stepNumber={4}
        recipientName="Maria Santos"
        applicantName="Maria Santos"
        recipientPhone="0917-123-4567"
        recipientEmail="maria@example.com"
      />,
    );

    expect(screen.getByRole('heading', { name: /draft applicant follow-up/i })).toBeInTheDocument();

    // Switch tone to Pastoral before generating
    await user.click(screen.getByRole('button', { name: 'Pastoral' }));
    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));

    await waitFor(() => {
      expect(mutateAsyncMock).toHaveBeenCalledWith({
        applicationId: 'app-123',
        mode: 'applicant_nudge',
        tone: 'pastoral',
        stepNumber: 4,
      });
    });

    // Viber hydrated message and direct chat deep link with phone number
    const textarea = await screen.findByLabelText(/viber message/i);
    expect(textarea).toHaveValue('Hi Maria Santos, checking in on your Observation schedule!');
    const viberLink = screen.getByRole('link', { name: /open viber/i });
    expect(viberLink.getAttribute('href')).toContain('viber://chat?number=%2B639171234567&text=');

    // Switch to SMS tab
    await user.click(screen.getByRole('button', { name: 'SMS' }));
    expect(screen.getByLabelText(/sms message/i)).toHaveValue(
      'Hi Maria Santos, quick reminder for Observation.',
    );
    const smsLink = screen.getByRole('link', { name: /open sms/i });
    expect(smsLink.getAttribute('href')).toContain('sms:+639171234567?body=');

    // Switch to Email tab
    await user.click(screen.getByRole('button', { name: 'Email' }));
    expect(screen.getByLabelText(/email subject/i)).toHaveValue(
      'Observation Follow-Up for Maria Santos',
    );
    expect(screen.getByLabelText(/email body/i)).toHaveValue(
      'Hello Maria Santos, let us know your available Sunday.',
    );
    const emailLink = screen.getByRole('link', { name: /open email/i });
    expect(emailLink.getAttribute('href')).toContain('mailto:maria@example.com?');
  });

  it('hydrates leader and applicant placeholders for endorsement_reminder and disables missing contact actions', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: {
        mode: 'endorsement_reminder',
        viber: 'Hi {{leader_name}}, gentle reminder for {{applicant_name}} endorsement.',
        sms: 'Hi {{leader_name}}, reminder for {{applicant_name}}.',
        email: {
          subject: 'Endorsement for {{applicant_name}}',
          body: 'Dear {{leader_name}}, please review {{applicant_name}}.',
        },
      },
    });

    const user = userEvent.setup();

    render(
      <RecruitmentFollowUpDraftDialog
        isOpen={true}
        onClose={onCloseMock}
        applicationId="app-456"
        mode="endorsement_reminder"
        recipientName="Pastor Mark"
        applicantName="Jane Doe"
        recipientPhone={null}
        recipientEmail={null}
      />,
    );

    expect(
      screen.getByRole('heading', { name: /draft dgroup leader reminder/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));

    expect(await screen.findByLabelText(/viber message/i)).toHaveValue(
      'Hi Pastor Mark, gentle reminder for Jane Doe endorsement.',
    );

    // SMS should be disabled when phone is missing
    await user.click(screen.getByRole('button', { name: 'SMS' }));
    expect(screen.getByRole('button', { name: /open sms/i })).toBeDisabled();

    // Email should be disabled when email is missing
    await user.click(screen.getByRole('button', { name: 'Email' }));
    expect(screen.getByRole('button', { name: /open email/i })).toBeDisabled();
  });

  it('copies active draft text to clipboard', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: {
        mode: 'applicant_nudge',
        viber: 'Hello {{applicant_name}}!',
        sms: 'Hi {{applicant_name}}',
        email: { subject: 'Subject', body: 'Body' },
      },
    });

    const user = userEvent.setup();
    const writeTextMock = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValueOnce(undefined);

    render(
      <RecruitmentFollowUpDraftDialog
        isOpen={true}
        onClose={onCloseMock}
        applicationId="app-789"
        mode="applicant_nudge"
        recipientName="Juan Dela Cruz"
        applicantName="Juan Dela Cruz"
      />,
    );

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));
    await screen.findByLabelText(/viber message/i);

    await user.click(screen.getByRole('button', { name: /copy/i }));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('Hello Juan Dela Cruz!');
      expect(toastSuccessMock).toHaveBeenCalledWith('Draft copied to clipboard');
    });
  });

  it('allows editing email subject & body, copies formatted email, handles errors, and resets on close', async () => {
    mutateAsyncMock.mockRejectedValueOnce(new Error('Service temporarily unavailable'));

    const user = userEvent.setup();
    render(
      <RecruitmentFollowUpDraftDialog
        isOpen={true}
        onClose={onCloseMock}
        applicationId="app-err"
        mode="applicant_nudge"
        recipientName="Ana"
        applicantName="Ana"
        recipientEmail="ana@example.com"
      />,
    );

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Service temporarily unavailable');
    });

    mutateAsyncMock.mockResolvedValueOnce({
      success: true,
      draft: {
        mode: 'applicant_nudge',
        viber: 'Hi {{applicant_name}}',
        sms: 'Hi {{applicant_name}}',
        email: { subject: 'Old Subject', body: 'Old Body' },
      },
    });

    await user.click(screen.getByRole('button', { name: /draft with hub ai/i }));
    await screen.findByLabelText(/viber message/i);

    // Edit Viber message
    const viberInput = screen.getByLabelText(/viber message/i);
    await user.clear(viberInput);
    await user.type(viberInput, 'Custom Viber');
    expect(viberInput).toHaveValue('Custom Viber');

    // Switch to SMS and edit SMS message
    await user.click(screen.getByRole('button', { name: 'SMS' }));
    const smsInput = screen.getByLabelText(/sms message/i);
    await user.clear(smsInput);
    await user.type(smsInput, 'Custom SMS');
    expect(smsInput).toHaveValue('Custom SMS');

    // Switch to Email, edit subject & body, and copy
    await user.click(screen.getByRole('button', { name: 'Email' }));
    const subjectInput = screen.getByLabelText(/email subject/i);
    await user.clear(subjectInput);
    await user.type(subjectInput, 'New Subject');

    const bodyInput = screen.getByLabelText(/email body/i);
    await user.clear(bodyInput);
    await user.type(bodyInput, 'New Body');

    const writeTextMock = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValueOnce(undefined);

    await user.click(screen.getByRole('button', { name: /copy/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('Subject: New Subject\n\nNew Body');
    });

    // Clipboard failure shows error toast
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Denied'));
    await user.click(screen.getByRole('button', { name: /cop(y|ied)/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Failed to copy to clipboard');
    });

    // Close dialog resets mutation and calls onClose
    await user.click(screen.getByRole('button', { name: /^close$/i }));
    expect(resetMock).toHaveBeenCalled();
    expect(onCloseMock).toHaveBeenCalled();
  });
});
