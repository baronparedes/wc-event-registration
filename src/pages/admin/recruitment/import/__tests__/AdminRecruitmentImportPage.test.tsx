import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestQueryClient } from '@/__tests__/unit-test-utils';
import { ROUTE_PATHS } from '@/config/constants';
import { useIsMobileViewport } from '@/hooks/utils';
import {
  bulkImportRecruitmentApplications,
  fetchExistingRecruitmentEmails,
  fetchRecruitmentSettings,
} from '@/lib/domain/recruitment';

import { ImportPreviewList } from '../components';
import { AdminRecruitmentImportPage } from '../index';

vi.mock('@/hooks/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/utils')>();
  return {
    ...actual,
    useIsMobileViewport: vi.fn(() => false),
  };
});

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

function createCsvFile(content: string, name = 'legacy-recruitment.csv') {
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(file, 'text', {
    value: () => Promise.resolve(content),
  });
  return file;
}

const MIXED_CSV = [
  'ID,Created,Role,Status,First Name,Last Name,Nickname,DOB,Mobile Number,Email,Gender,Endorsement Info,Scheduled Interview On,GCL 1 Course Status,GLC 2 Course Status,Life Stage,Doctrinal Survey Remarks,Doctrinal Survey Score',
  '1,2024-01-15T09:00:00Z,Usher,active,Juan,Dela Cruz,Juan,1995-04-20,09171234567,juan@example.com,Male,Endorsed,2024-02-01T10:00:00Z,Yes,On-going,Single,"",1',
  '2,2024-01-16T09:00:00Z,Prayer Coach,active,Maria,Santos,Mia,1993-08-12,09179998888,existing@example.com,Female,,,Yes,No,Married,"",',
  '3,2024-01-17T09:00:00Z,Usher,active,,NoName,NN,bad-dob,09170001111,invalid-email,Male,,,UnknownValue,,Single,"",',
].join('\n');

describe('AdminRecruitmentImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useIsMobileViewport).mockReturnValue(false);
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
      survey_questions: [
        {
          field_key: 'survey_q1',
          label: 'Jesus Christ is God.',
          field_type: 'radio',
          is_required: true,
          is_active: true,
          correct_answer: 'true',
        },
        {
          field_key: 'survey_q2',
          label: 'Salvation is by grace.',
          field_type: 'radio',
          is_required: true,
          is_active: true,
          correct_answer: 'true',
        },
      ],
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

  it('renders upload dropzone, downloads template CSV, and navigates back', () => {
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderPage();

    expect(
      screen.getByRole('heading', { name: /Import Recruitment Applications/i }),
    ).toBeInTheDocument();

    const downloadButtons = screen.getAllByRole('button', { name: /Download Template CSV/i });
    fireEvent.click(downloadButtons[0]);
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock');

    fireEvent.click(screen.getByRole('button', { name: /Back to Recruitment/i }));
    expect(screen.getByText('Recruitment List Page')).toBeInTheDocument();

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('supports drag-and-drop upload, tab/search filtering, cancel confirm, and completing import', async () => {
    renderPage();

    const dropzone = screen
      .getByText(/Click to upload or drag and drop legacy recruitment CSV/i)
      .closest('label')!;

    fireEvent.dragOver(dropzone);
    fireEvent.dragLeave(dropzone);
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [createCsvFile(MIXED_CSV)] },
    });

    await waitFor(() => {
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
      expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    });

    expect(screen.getAllByText('GLC 1: Completed').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('GLC 2: Ongoing')).toBeInTheDocument();

    // Switch filter tabs: Ready, Duplicates, Errors, All
    fireEvent.click(screen.getByRole('tab', { name: /Ready \(1\)/i }));
    expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.queryByText('Maria Santos')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Duplicates \(1\)/i }));
    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.queryByText('Juan Dela Cruz')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Errors \(1\)/i }));
    expect(screen.getByText('NoName')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /All \(3\)/i }));

    // Search filtering + empty state
    const searchInput = screen.getByPlaceholderText(/Filter by name, email, phone/i);
    fireEvent.change(searchInput, { target: { value: 'does-not-exist' } });
    await waitFor(() => {
      expect(screen.getByText(/No matching rows/i)).toBeInTheDocument();
    });
    fireEvent.change(searchInput, { target: { value: 'Juan' } });
    await waitFor(() => {
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    });

    // Open confirm dialog then cancel
    fireEvent.click(screen.getByRole('button', { name: /Import 1 Applicants/i }));
    expect(
      screen.getByRole('heading', { name: /Confirm Legacy Recruitment Import/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Re-open and confirm import
    fireEvent.click(screen.getByRole('button', { name: /Import 1 Applicants/i }));
    const confirmButtons = screen.getAllByRole('button', { name: /Import 1 Applicants/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/Import Successfully Completed/i)).toBeInTheDocument();
    });

    expect(bulkImportRecruitmentApplications).toHaveBeenCalledTimes(1);

    // Navigate back from completion screen
    const backButtons = screen.getAllByRole('button', { name: /Back to Recruitment/i });
    fireEvent.click(backButtons[backButtons.length - 1]);
    expect(screen.getByText('Recruitment List Page')).toBeInTheDocument();
  });

  it('handles parse errors, file read failures, change file, and mutation errors', async () => {
    renderPage();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    // 1. Parse error (empty CSV)
    fireEvent.change(fileInput, { target: { files: [createCsvFile('   ', 'empty.csv')] } });
    await waitFor(() => {
      expect(screen.getByText(/Unable to parse file/i)).toBeInTheDocument();
    });

    // Reset via Change File
    fireEvent.click(screen.getByRole('button', { name: /Change File/i }));
    expect(
      screen.getByText(/Click to upload or drag and drop legacy recruitment CSV/i),
    ).toBeInTheDocument();

    // 2. Thrown error during file reading
    const brokenFile = new File(['bad'], 'broken.csv', { type: 'text/csv' });
    Object.defineProperty(brokenFile, 'text', {
      value: () => Promise.reject(new Error('Disk read error')),
    });
    const fileInput2 = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput2, { target: { files: [brokenFile] } });
    await waitFor(() => {
      expect(screen.getByText(/Disk read error/i)).toBeInTheDocument();
    });

    // Reset and trigger mutation failure
    fireEvent.click(screen.getByRole('button', { name: /Change File/i }));
    vi.mocked(bulkImportRecruitmentApplications).mockRejectedValueOnce(
      new Error('RPC timeout error'),
    );

    const fileInput3 = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput3, { target: { files: [createCsvFile(MIXED_CSV)] } });
    await waitFor(() => {
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Import 1 Applicants/i }));
    const confirmButtons = screen.getAllByRole('button', { name: /Import 1 Applicants/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/RPC timeout error/i)).toBeInTheDocument();
    });
  });

  it('renders mobile card preview layout with valid, warning, duplicate, and invalid rows', async () => {
    vi.mocked(useIsMobileViewport).mockReturnValue(true);

    renderPage();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [createCsvFile(MIXED_CSV)] } });

    await waitFor(() => {
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
      expect(screen.getByText('Maria Santos')).toBeInTheDocument();
      expect(screen.getByText('NoName')).toBeInTheDocument();
    });

    expect(screen.getByText('Endorsed')).toBeInTheDocument();
    expect(screen.getAllByText('GLC 1: Completed').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('GLC 2: Ongoing')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getAllByText(/Duplicate \(Skip\)/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Invalid')).toBeInTheDocument();
  });

  it('renders empty state directly in ImportPreviewList when rows array is empty', () => {
    render(<ImportPreviewList rows={[]} />);
    expect(screen.getByText(/No matching rows/i)).toBeInTheDocument();
  });
});
