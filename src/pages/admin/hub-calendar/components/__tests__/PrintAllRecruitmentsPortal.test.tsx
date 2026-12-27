import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  mockApplication,
  mockTransaction,
} from '@/pages/admin/recruitment/__tests__/testDetailDialogHelpers';

import {
  type PrintAllRecruitmentsJob,
  PrintAllRecruitmentsPortal,
} from '../selected-date-details/PrintAllRecruitmentsPortal';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: vi.fn(() => ({ data: null })),
}));

vi.mock('@/lib/infrastructure', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/infrastructure');
  return {
    ...actual,
    ensureResourcesReady: vi.fn(() => Promise.resolve()),
  };
});

describe('PrintAllRecruitmentsPortal', () => {
  const originalTitle = document.title;
  const originalPrint = window.print;

  beforeEach(() => {
    vi.clearAllMocks();
    document.title = 'Hub Calendar';
    document.body.classList.remove('printing-sheet');
  });

  afterEach(() => {
    document.title = originalTitle;
    window.print = originalPrint;
    document.body.classList.remove('printing-sheet');
  });

  it('renders nothing when job is null', () => {
    render(<PrintAllRecruitmentsPortal job={null} onComplete={vi.fn()} />);
    expect(document.body).not.toHaveClass('printing-sheet');
    expect(screen.queryByText('Applicant Information Sheet')).not.toBeInTheDocument();
  });

  it('renders one page-broken card per applicant, triggers window.print, and cleans up on afterprint', async () => {
    const printSpy = vi.fn();
    window.print = printSpy;
    const onComplete = vi.fn();

    const job: PrintAllRecruitmentsJob = {
      isoDateKey: '2026-12-27',
      items: [
        {
          application: { ...mockApplication, id: 'app-1', full_name: 'Test Applicant One' },
          transactions: [mockTransaction],
          step_notes: [],
        },
        {
          application: { ...mockApplication, id: 'app-2', full_name: 'Test Applicant Two' },
          transactions: [],
          step_notes: [],
        },
      ],
      surveyQuestions: [],
    };

    render(<PrintAllRecruitmentsPortal job={job} onComplete={onComplete} />);

    expect(document.body).toHaveClass('printing-sheet');
    expect(document.title).toBe('Scheduled Applicants — 2026-12-27');
    expect(screen.getByText(/Test Applicant One/)).toBeInTheDocument();
    expect(screen.getByText(/Test Applicant Two/)).toBeInTheDocument();
    expect(document.querySelectorAll('.print-page-break')).toHaveLength(1);

    await waitFor(() => {
      expect(printSpy).toHaveBeenCalledTimes(1);
    });

    window.dispatchEvent(new Event('afterprint'));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(document.body).not.toHaveClass('printing-sheet');
    expect(document.title).toBe('Hub Calendar');
  });
});
