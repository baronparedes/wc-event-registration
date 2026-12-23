import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestQueryClient } from '@/__tests__/unit-test-utils';
import { ROUTE_PATHS } from '@/config/constants';
import {
  bulkImportRecruitmentApplications,
  fetchExistingRecruitmentEmails,
  fetchRecruitmentSettings,
} from '@/lib/domain/recruitment';

import { AdminRecruitmentImportPage } from '../index';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    fetchExistingRecruitmentEmails: vi.fn(),
    fetchRecruitmentSettings: vi.fn(),
    bulkImportRecruitmentApplications: vi.fn(),
  };
});

function renderPage() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ROUTE_PATHS.adminRecruitmentImport]}>
        <Routes>
          <Route
            path={ROUTE_PATHS.adminRecruitmentImport}
            element={<AdminRecruitmentImportPage />}
          />
          <Route path={ROUTE_PATHS.adminRecruitment} element={<div>Recruitment List Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const VALID_CSV = [
  'ID,Created,Role,Status,First Name,Last Name,Nickname,DOB,Mobile Number,Email,Gender,Endorsement Info,Scheduled Interview On,Life Stage',
  '1,2024-01-15T09:00:00Z,Usher,active,Juan,Dela Cruz,Juan,1995-04-20,09171234567,juan@example.com,Male,Endorsed,2024-02-01T10:00:00Z,Single',
  '2,2024-01-16T09:00:00Z,Prayer Coach,active,Maria,Santos,Mia,1993-08-12,09179998888,existing@example.com,Female,,,Married',
].join('\n');

describe('AdminRecruitmentImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchExistingRecruitmentEmails).mockResolvedValue(new Set(['existing@example.com']));
    vi.mocked(fetchRecruitmentSettings).mockResolvedValue({
      id: 1,
      is_recruitment_open: true,
      eligibility_rules: {
        min_age: 18,
        max_age: 45,
        requires_glc1_completed: true,
        min_dgroup_months: 6,
      },
      vmt_registration_url: '',
      orientation_instructions: '',
      survey_questions: [],
      endorsement_questions: [],
      updated_at: '2026-01-01T00:00:00Z',
    });
    vi.mocked(bulkImportRecruitmentApplications).mockResolvedValue({
      success: true,
      inserted_count: 1,
      skipped_count: 0,
      total_count: 1,
    });
  });

  it('renders upload dropzone and page header initially', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: /Import Recruitment Applications/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Click to upload or drag and drop legacy recruitment CSV/i),
    ).toBeInTheDocument();
  });

  it('parses CSV, previews rows, confirms import, and shows completion summary', async () => {
    renderPage();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([VALID_CSV], 'legacy-recruitment.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(VALID_CSV),
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
      expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    });

    expect(screen.getByText('Endorsed')).toBeInTheDocument();
    expect(screen.getAllByText('Duplicate (Skip)').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: /Import 1 Applicants/i }));

    expect(
      screen.getByRole('heading', { name: /Confirm Legacy Recruitment Import/i }),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /Import 1 Applicants/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/Import Successfully Completed/i)).toBeInTheDocument();
    });

    expect(bulkImportRecruitmentApplications).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Import Another File/i }));
    expect(
      screen.getByText(/Click to upload or drag and drop legacy recruitment CSV/i),
    ).toBeInTheDocument();
  });

  it('navigates back to recruitment list when clicking Back to Recruitment', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Back to Recruitment/i }));
    expect(screen.getByText('Recruitment List Page')).toBeInTheDocument();
  });
});
