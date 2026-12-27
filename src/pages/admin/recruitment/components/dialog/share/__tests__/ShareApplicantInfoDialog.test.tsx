import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isMobileDevice } from '@/lib/infrastructure';
import {
  mockApplication,
  mockTransaction,
} from '@/pages/admin/recruitment/__tests__/testDetailDialogHelpers';

import { ShareApplicantInfoDialog } from '../ShareApplicantInfoDialog';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: vi.fn(() => ({ data: null })),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useRecruitmentSettingsQuery: vi.fn(() => ({
    data: {
      survey_questions: [
        {
          id: 'sq-1',
          field_key: 'survey_q1',
          label: 'Jesus Christ is God.',
          correct_answer: 'true',
          explanation: 'John 1:1',
        },
      ],
    },
  })),
}));

vi.mock('@/lib/infrastructure', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/infrastructure');
  return {
    ...actual,
    isMobileDevice: vi.fn(() => false),
  };
});

describe('ShareApplicantInfoDialog', () => {
  const originalTitle = document.title;

  beforeEach(() => {
    vi.clearAllMocks();
    document.title = 'Recruitment Admin';
    document.body.classList.remove('printing-sheet');
  });

  afterEach(() => {
    document.title = originalTitle;
    document.body.classList.remove('printing-sheet');
  });

  it('renders preview, section toggles, print button, and ImageCanvas actions when open', () => {
    render(
      <ShareApplicantInfoDialog
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        transactions={[mockTransaction]}
      />,
    );

    expect(
      screen.getByRole('heading', { name: /share \/ print applicant info/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Emergency Contact')).toBeChecked();
    expect(screen.getByLabelText('9-Step Pipeline Progress')).toBeChecked();
    expect(screen.getByLabelText('Biblical Survey Summary')).toBeChecked();

    expect(screen.getByRole('button', { name: /print \/ save as pdf/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^share$/i })).toBeInTheDocument();
    expect(document.body).toHaveClass('printing-sheet');
  });

  it('toggles optional sections off and on', async () => {
    const user = userEvent.setup();

    render(
      <ShareApplicantInfoDialog
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        transactions={[mockTransaction]}
      />,
    );

    expect(screen.getAllByText('Emergency Contact').length).toBeGreaterThan(1);

    await user.click(screen.getByLabelText('Emergency Contact'));
    // Only the checkbox label remains; card headings in preview/hidden/print are gone
    expect(screen.getAllByText('Emergency Contact')).toHaveLength(1);

    await user.click(screen.getByLabelText('Biblical Survey Summary'));
    expect(screen.getAllByText('Biblical Survey Summary')).toHaveLength(1);
  });

  it('calls window.print and sets/restores document.title when Print / Save as PDF is clicked', async () => {
    const user = userEvent.setup();
    const originalPrint = window.print;
    const printSpy = vi.fn();
    window.print = printSpy;

    try {
      render(
        <ShareApplicantInfoDialog
          isOpen={true}
          onClose={vi.fn()}
          application={mockApplication}
          transactions={[mockTransaction]}
        />,
      );

      await user.click(screen.getByRole('button', { name: /print \/ save as pdf/i }));

      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(document.title).toBe('Test Timothy Paul — Applicant Info');

      window.dispatchEvent(new Event('afterprint'));
      expect(document.title).toBe('Recruitment Admin');
    } finally {
      window.print = originalPrint;
    }
  });

  it('removes printing-sheet class from body when closed', () => {
    const { rerender } = render(
      <ShareApplicantInfoDialog
        isOpen={true}
        onClose={vi.fn()}
        application={mockApplication}
        transactions={[mockTransaction]}
      />,
    );

    expect(document.body).toHaveClass('printing-sheet');

    rerender(
      <ShareApplicantInfoDialog
        isOpen={false}
        onClose={vi.fn()}
        application={mockApplication}
        transactions={[mockTransaction]}
      />,
    );

    expect(document.body).not.toHaveClass('printing-sheet');
  });

  it('renders mobile share actions without Download Image when on mobile device', () => {
    vi.mocked(isMobileDevice).mockReturnValueOnce(true);

    render(
      <ShareApplicantInfoDialog
        isOpen={true}
        onClose={vi.fn()}
        application={{ ...mockApplication, full_name: '   ' }}
        transactions={[]}
      />,
    );

    expect(screen.getByRole('button', { name: /copy image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /share image/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download image/i })).not.toBeInTheDocument();
  });
});
