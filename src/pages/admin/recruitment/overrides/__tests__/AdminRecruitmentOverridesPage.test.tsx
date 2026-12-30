import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestQueryClient } from '@/__tests__/unit-test-utils';
import { ROUTE_PATHS } from '@/config/constants';
import { useIsMobileViewport } from '@/hooks/utils';
import {
  type RecruitmentOverrideRowItem,
  fetchAdminRecruitmentOverridesPage,
  fetchReviewerUsers,
  overrideRecruitmentDetails,
} from '@/lib/domain/recruitment';

import {
  formatApplicationStatusLabel,
  formatStepStatusLabel,
  getStepStatusBadgeVariant,
  isoToManilaDateTimeLocal,
  manilaDateTimeLocalToIso,
} from '../constants';
import { AdminRecruitmentOverridesPage } from '../index';

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: () => true,
  }),
}));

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
    fetchAdminRecruitmentOverridesPage: vi.fn(),
    overrideRecruitmentDetails: vi.fn(),
    fetchReviewerUsers: vi.fn().mockResolvedValue([]),
  };
});

const SAMPLE_ROW: RecruitmentOverrideRowItem = {
  application: {
    id: '11111111-1111-4111-8111-111111111111',
    auth_user_id: null,
    application_type: 'new',
    email: 'test.applicant@example.com',
    first_name: 'Test First',
    middle_name: null,
    last_name: 'Test Last',
    full_name: 'Test Applicant',
    nickname: 'Test Nick',
    phone: '09171234567',
    date_of_birth: '1995-05-15',
    gender: 'Male',
    life_stage: 'Single',
    desired_role: 'Prayer Coach',
    confirmed_role: null,
    status: 'active',
    current_step: 3,
    avatar_object_key: null,
    ccf_vmt_id: null,
    ccf_vmt_date: null,
    vmt_registered: false,
    vmt_registered_at: null,
    vmt_verified_by: null,
    promoted_user_id: null,
    assigned_rfid_member_id: null,
    service_commitments: {},
    personal_details: { occupation: 'Engineer', company_name: null, wedding_anniversary: null },
    emergency_contact: { name: 'Test Contact', phone: '09179876543', relation: 'Parent' },
    application_history: { is_first_time_applicant: true, previous_application_notes: null },
    spiritual_background: {
      ccf_member_since: '2020 Jan',
      glc1_status: 'Completed',
      glc2_status: 'None',
      other_ministries: null,
    },
    dgroup_info: {
      is_constant_attendee: true,
      member_since: '2021 Jan',
      leader_name: 'Test Leader',
      leader_email: 'leader@example.com',
      leader_phone: '09181234567',
      is_dgroup_leader: false,
      leader_since: null,
      dgroup_member_count: null,
    },
    dgroup_approval_id: null,
    dgroup_approval_status: null,
    survey_answers: {},
    survey_score: 18,
    survey_total: 20,
    applicant_attested_at: '2026-10-01T00:00:00Z',
    deployed_at: null,
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
  },
  latestTransactionsByStep: {
    2: {
      id: '22222222-2222-4222-8222-222222222222',
      application_id: '11111111-1111-4111-8111-111111111111',
      step_number: 2,
      step_key: 'interview',
      attempt_number: 1,
      transaction_type: 'completed',
      from_step: null,
      to_step: null,
      status: 'completed',
      assigned_reviewer_id: null,
      assigned_reviewer_name: null,
      scheduled_at: '2026-10-01T01:00:00Z',
      completed_at: '2026-10-01T02:00:00Z',
      rubric_data: {},
      notes: 'Migrated from legacy application record',
      applicant_visible_notes: null,
      created_by_user_id: null,
      created_at: '2026-10-01T00:00:00Z',
    },
  },
  missingCoachSteps: [2],
  isLegacyImport: true,
};

function renderPage() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ROUTE_PATHS.adminRecruitmentOverrides]}>
        <Routes>
          <Route
            path={ROUTE_PATHS.adminRecruitmentOverrides}
            element={<AdminRecruitmentOverridesPage />}
          />
          <Route
            path={ROUTE_PATHS.adminRecruitmentEndorsementOverridePattern}
            element={<div>Endorsement Override Page</div>}
          />
          <Route path={ROUTE_PATHS.adminRecruitment} element={<div>Pipeline Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminRecruitmentOverridesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useIsMobileViewport).mockReturnValue(false);
    vi.mocked(fetchAdminRecruitmentOverridesPage).mockResolvedValue({
      rows: [SAMPLE_ROW],
      count: 1,
    });
    vi.mocked(overrideRecruitmentDetails).mockResolvedValue({
      success: true,
      application_id: SAMPLE_ROW.application.id,
      updated_application: true,
      overridden_steps: [2],
    });
  });

  it('converts Asia/Manila datetime-local values and formats status badges cleanly', () => {
    expect(isoToManilaDateTimeLocal(null)).toBe('');
    expect(isoToManilaDateTimeLocal('invalid-date')).toBe('');
    expect(isoToManilaDateTimeLocal('2026-10-01T01:30:00Z')).toBe('2026-10-01T09:30');
    expect(manilaDateTimeLocalToIso('')).toBeNull();
    expect(manilaDateTimeLocalToIso('invalid')).toBeNull();
    expect(manilaDateTimeLocalToIso('2026-10-01T09:30')).toBe('2026-10-01T01:30:00.000Z');

    expect(formatApplicationStatusLabel('on_hold')).toBe('On Hold');
    expect(formatStepStatusLabel('in_progress')).toBe('In Progress');
    expect(getStepStatusBadgeVariant('completed')).toBe('default');
    expect(getStepStatusBadgeVariant('scheduled')).toBe('accent');
    expect(getStepStatusBadgeVariant('pending')).toBe('secondary');
    expect(getStepStatusBadgeVariant('declined')).toBe('destructive');
    expect(getStepStatusBadgeVariant('locked')).toBe('outline');
  });

  it('renders read-only table rows with legacy and missing coach indicators', async () => {
    renderPage();

    expect(await screen.findByText('Test Applicant')).toBeInTheDocument();
    expect(screen.getByText('Legacy')).toBeInTheDocument();
    expect(screen.getByText('1 Missing Coach')).toBeInTheDocument();
    expect(screen.getByText('Silent & Strictly Audited Mode')).toBeInTheDocument();
    expect(screen.getByText('Step 3: Orientation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Override Details/i })).toBeInTheDocument();
  });

  it('renders empty state and error banner appropriately', async () => {
    vi.mocked(fetchAdminRecruitmentOverridesPage).mockResolvedValueOnce({
      rows: [],
      count: 0,
    });
    renderPage();
    expect(await screen.findByText('No matching recruitment records')).toBeInTheDocument();
  });

  it('renders error banner when query fails', async () => {
    vi.mocked(fetchAdminRecruitmentOverridesPage).mockRejectedValueOnce(new Error('Network down'));
    renderPage();
    expect(await screen.findByText('Failed to load recruitment records')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
  });

  it('applies quick filters for Missing Coach, Legacy Imported, and All Records', async () => {
    renderPage();

    expect(await screen.findByText('Test Applicant')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Missing Coach' }));
    await waitFor(() => {
      expect(fetchAdminRecruitmentOverridesPage).toHaveBeenCalledWith(
        expect.objectContaining({ quickFilter: 'missing_coach' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Legacy Imported' }));
    await waitFor(() => {
      expect(fetchAdminRecruitmentOverridesPage).toHaveBeenCalledWith(
        expect.objectContaining({ quickFilter: 'legacy' }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'All Records' }));
    await waitFor(() => {
      expect(fetchAdminRecruitmentOverridesPage).toHaveBeenCalledWith(
        expect.objectContaining({ quickFilter: 'all' }),
      );
    });
  });

  it('renders mobile cards cleanly and opens the override modal', async () => {
    vi.mocked(useIsMobileViewport).mockReturnValue(true);
    const deployedRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '33333333-3333-4333-8333-333333333333',
        status: 'deployed',
        confirmed_role: 'Usher',
      },
      missingCoachSteps: [],
      isLegacyImport: false,
    };
    const onHoldRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '44444444-4444-4444-8444-444444444444',
        status: 'on_hold',
      },
    };
    const archivedRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '55555555-5555-4555-8555-555555555555',
        status: 'archived',
      },
    };

    vi.mocked(fetchAdminRecruitmentOverridesPage).mockResolvedValueOnce({
      rows: [SAMPLE_ROW, deployedRow, onHoldRow, archivedRow],
      count: 25,
    });
    renderPage();

    expect(await screen.findAllByText('Test Applicant')).toHaveLength(4);
    expect(screen.getByText('All Assigned')).toBeInTheDocument();

    const overrideButtons = screen.getAllByRole('button', { name: /Override Details/i });
    fireEvent.click(overrideButtons[0]);
    expect(
      await screen.findByText('Override Recruitment Details & Assignments'),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('tab', { name: /Step 3: Orientation/i }),
    );
    expect(screen.getByRole('heading', { name: 'Step 3: Orientation' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.queryByText('Override Recruitment Details & Assignments'),
    ).not.toBeInTheDocument();
  });

  it('supports search, status tab, step filter, and Back to Pipeline navigation', async () => {
    renderPage();

    expect(await screen.findByText('Test Applicant')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search applicant name, email, or phone...');
    fireEvent.change(searchInput, { target: { value: 'Test' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Active' }));
    await waitFor(() => {
      expect(fetchAdminRecruitmentOverridesPage).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' }),
      );
    });

    const stepFilterTrigger = document.getElementById(
      'recruitment-overrides-step-filter',
    ) as HTMLElement;
    fireEvent.click(stepFilterTrigger);
    fireEvent.click(await screen.findByRole('option', { name: 'Step 3: Orientation' }));
    await waitFor(() => {
      expect(fetchAdminRecruitmentOverridesPage).toHaveBeenCalledWith(
        expect.objectContaining({ currentStep: 3 }),
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Back to Pipeline/i }));
    expect(await screen.findByText('Pipeline Page')).toBeInTheDocument();
  });

  it('opens the widened override modal, edits app + step fields, and saves with required reason', async () => {
    renderPage();

    expect(await screen.findByText('Test Applicant')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Override Details/i }));

    expect(
      await screen.findByText('Override Recruitment Details & Assignments'),
    ).toBeInTheDocument();

    // Edit application-level fields inside modal
    fireEvent.click(document.getElementById('override-app-status') as HTMLElement);
    fireEvent.click(await screen.findByRole('option', { name: 'On Hold' }));

    fireEvent.click(document.getElementById('override-current-step') as HTMLElement);
    fireEvent.click(await screen.findByRole('option', { name: 'Step 4: Observation' }));

    fireEvent.click(document.getElementById('override-desired-role') as HTMLElement);
    fireEvent.click(await screen.findByRole('option', { name: 'Usher' }));

    fireEvent.click(document.getElementById('override-confirmed-role') as HTMLElement);
    fireEvent.click(await screen.findByRole('option', { name: 'Usher' }));

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Step 3: Orientation/i }));
    fireEvent.click(document.getElementById('step-3-status') as HTMLElement);
    fireEvent.click(await screen.findByRole('option', { name: 'Skipped' }));

    fireEvent.click(within(dialog).getByRole('button', { name: /Step 2: Interview/i }));

    fireEvent.change(screen.getByLabelText('Scheduled At'), {
      target: { value: '2026-10-02T10:00' },
    });
    fireEvent.change(screen.getByLabelText('Completed At'), {
      target: { value: '2026-10-02T11:00' },
    });
    fireEvent.change(screen.getByLabelText('Step Notes'), {
      target: { value: 'Assigned Coach Maria retroactively' },
    });

    const saveButton = screen.getByRole('button', { name: 'Save Overrides' });
    expect(saveButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Audit Reason/i), {
      target: { value: 'Backfilling legacy import step notes from 2026 tracker' },
    });

    expect(saveButton).toBeEnabled();
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(overrideRecruitmentDetails).toHaveBeenCalledWith(
        expect.objectContaining({
          application_id: SAMPLE_ROW.application.id,
          override_reason: 'Backfilling legacy import step notes from 2026 tracker',
          application_updates: {
            status: 'on_hold',
            current_step: 4,
            desired_role: 'Usher',
            confirmed_role: 'Usher',
          },
          step_overrides: expect.arrayContaining([
            expect.objectContaining({
              step_number: 2,
              status: 'completed',
              scheduled_at: '2026-10-02T02:00:00.000Z',
              completed_at: '2026-10-02T03:00:00.000Z',
              notes: 'Assigned Coach Maria retroactively',
            }),
            expect.objectContaining({
              step_number: 3,
              status: 'skipped',
            }),
          ]),
        }),
      );
    });
  });

  it('allows selecting a coach via ReviewerUserPicker and handles dialog save errors', async () => {
    const deployedRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '66666666-6666-4666-8666-666666666666',
        status: 'deployed',
        confirmed_role: 'Usher',
        dgroup_approval_status: 'approved',
      },
      missingCoachSteps: [],
      isLegacyImport: false,
    };
    const onHoldRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '77777777-7777-4777-8777-777777777777',
        status: 'on_hold',
        dgroup_approval_status: 'rejected',
      },
    };
    const declinedRow: RecruitmentOverrideRowItem = {
      ...SAMPLE_ROW,
      application: {
        ...SAMPLE_ROW.application,
        id: '88888888-8888-4888-8888-888888888888',
        status: 'declined',
        application_type: 'reactivation_orientation',
      },
    };

    vi.mocked(fetchAdminRecruitmentOverridesPage).mockResolvedValueOnce({
      rows: [SAMPLE_ROW, deployedRow, onHoldRow, declinedRow],
      count: 4,
    });
    vi.mocked(fetchReviewerUsers).mockResolvedValue([
      {
        id: '55555555-5555-4555-8555-555555555555',
        name: 'Test Coach',
        full_name: 'Test Coach',
        nickname: 'Test Coach',
        email: 'coach@example.com',
        role: 'Prayer Coach',
        avatar_object_key: null,
      },
    ]);
    vi.mocked(overrideRecruitmentDetails).mockRejectedValueOnce(new Error('Dialog save failed'));

    renderPage();

    expect(await screen.findAllByText('Test Applicant')).toHaveLength(4);
    expect(screen.getByText('All Assigned')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Override Details/i })[0]);
    expect(
      await screen.findByText('Override Recruitment Details & Assignments'),
    ).toBeInTheDocument();

    const reviewerInput = screen.getByPlaceholderText('Search coach to assign (or leave blank)...');
    fireEvent.focus(reviewerInput);
    fireEvent.change(reviewerInput, { target: { value: 'Test' } });

    const coachOption = await screen.findByText('Test Coach');
    fireEvent.click(coachOption);

    fireEvent.change(screen.getByLabelText(/Audit Reason/i), {
      target: { value: 'Assigning coach retroactively from tracker' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Overrides' }));

    await waitFor(() => {
      expect(overrideRecruitmentDetails).toHaveBeenCalledWith(
        expect.objectContaining({
          step_overrides: [
            expect.objectContaining({
              step_number: 2,
              assigned_reviewer_id: '55555555-5555-4555-8555-555555555555',
              assigned_reviewer_name: 'Test Coach',
            }),
          ],
        }),
      );
    });
  });

  it('navigates to the dedicated DGroup endorsement override page from inside the override modal', async () => {
    renderPage();

    expect(await screen.findByText('Test Applicant')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Override Details/i }));

    expect(await screen.findByText('DGroup Endorsement')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Override & Fill Out Endorsement/i }));

    expect(await screen.findByText('Endorsement Override Page')).toBeInTheDocument();
  });
});
