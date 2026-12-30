import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecruitmentApplication } from '@/lib/domain/recruitment';

import { RecruitmentTable } from '../RecruitmentTable';

function createMockApplication(overrides: Partial<RecruitmentApplication>): RecruitmentApplication {
  return {
    id: 'app-default-id',
    auth_user_id: null,
    email: 'test.applicant@example.com',
    first_name: 'Test Maria',
    middle_name: null,
    last_name: 'Test Santos',
    full_name: 'Test Maria Santos',
    nickname: 'Test Mars',
    phone: '09171234567',
    date_of_birth: '1996-03-20',
    gender: 'Female',
    life_stage: 'Single',
    avatar_object_key: null,
    desired_role: 'Prayer Coach',
    confirmed_role: 'Prayer Coach',
    personal_details: {
      occupation: 'Accountant',
      company_name: null,
      wedding_anniversary: null,
    },
    emergency_contact: {
      name: 'Test Jose Santos',
      phone: '09181234567',
      relation: 'Father',
    },
    application_history: {
      is_first_time_applicant: true,
      previous_application_notes: null,
    },
    spiritual_background: {
      ccf_member_since: '2019',
      other_ministries: null,
      glc1_status: 'Completed',
      glc2_status: 'Completed',
    },
    dgroup_info: {
      is_constant_attendee: true,
      member_since: '2018',
      leader_name: 'Test Grace Leader',
      leader_email: 'grace@example.com',
      leader_phone: '09191234567',
      is_dgroup_leader: false,
      leader_since: null,
      dgroup_member_count: null,
    },
    applicant_attested_at: '2026-11-01T10:00:00Z',
    survey_answers: {},
    survey_score: 19,
    survey_total: 20,
    current_step: 2,
    status: 'active',
    dgroup_approval_id: 'approval-123',
    vmt_registered: false,
    ccf_vmt_id: null,
    ccf_vmt_date: null,
    vmt_registered_at: null,
    vmt_verified_by: null,
    service_commitments: {},
    assigned_rfid_member_id: null,
    promoted_user_id: null,
    deployed_at: null,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    ...overrides,
  };
}

const sampleApplications: RecruitmentApplication[] = [
  createMockApplication({
    id: 'app-1',
    full_name: 'Test Maria Santos',
    nickname: 'Test Mars',
    email: 'maria@example.com',
    status: 'active',
    current_step: 2,
    survey_score: 19,
    survey_total: 20,
    dgroup_approval_id: 'approval-123',
    dgroup_approval_status: 'approved',
  }),
  createMockApplication({
    id: 'app-2',
    full_name: 'Test Juan Dela Cruz',
    nickname: '',
    email: 'juan@example.com',
    confirmed_role: null,
    desired_role: 'Backroom Support',
    status: 'deployed',
    current_step: 9,
    survey_score: 15,
    survey_total: 20,
    dgroup_approval_id: 'approval-456',
    dgroup_approval_status: 'pending',
  }),
  createMockApplication({
    id: 'app-3',
    full_name: 'Test Archived Applicant',
    nickname: '',
    email: 'archived@example.com',
    status: 'archived',
    current_step: 3,
    survey_score: 12,
    survey_total: 20,
    dgroup_approval_id: 'approval-789',
    dgroup_approval_status: 'rejected',
  }),
  createMockApplication({
    id: 'app-4',
    full_name: 'Test Unlinked Applicant',
    nickname: '',
    email: 'unlinked@example.com',
    status: 'active',
    current_step: 1,
    survey_score: 10,
    survey_total: 20,
    dgroup_approval_id: null,
    dgroup_approval_status: null,
  }),
];

describe('RecruitmentTable', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const renderWithClient = (ui: React.ReactElement) => {
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  };

  it('renders table headers and applicant rows properly', () => {
    const handleSelect = vi.fn();
    renderWithClient(
      <RecruitmentTable applications={sampleApplications} onSelectApplication={handleSelect} />,
    );

    expect(screen.getByText('Applicant')).toBeInTheDocument();
    expect(screen.getByText('Current Step')).toBeInTheDocument();
    expect(screen.getByText('Endorsement')).toBeInTheDocument();
    expect(screen.getByText('Survey Score')).toBeInTheDocument();

    expect(screen.getByText(/Test Maria Santos \(Test Mars\)/i)).toBeInTheDocument();
    expect(screen.getByText('maria@example.com')).toBeInTheDocument();
    expect(screen.getByText('Test Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.getByText('19 / 20')).toBeInTheDocument();
    expect(screen.getByText('15 / 20')).toBeInTheDocument();
    expect(screen.getByText('Endorsed')).toBeInTheDocument();
    expect(screen.getAllByText('Pending')).toHaveLength(2);
    expect(screen.getByText('Not Endorsed')).toBeInTheDocument();
  });

  it('triggers onSelectApplication when Review button is clicked', () => {
    const handleSelect = vi.fn();
    renderWithClient(
      <RecruitmentTable applications={sampleApplications} onSelectApplication={handleSelect} />,
    );

    const reviewButtons = screen.getAllByRole('button', { name: /Review/i });
    fireEvent.click(reviewButtons[0]);

    expect(handleSelect).toHaveBeenCalledWith(sampleApplications[0]);
  });

  it('renders SMS, Viber, and Email quick-contact controls without Copy button in table rows', () => {
    const handleSelect = vi.fn();
    renderWithClient(
      <RecruitmentTable
        applications={[sampleApplications[0]]}
        onSelectApplication={handleSelect}
      />,
    );

    expect(screen.getByTestId('contact-sms-link')).toHaveAttribute('href', 'sms:+639171234567');
    expect(screen.getByTestId('contact-viber-link')).toHaveAttribute(
      'href',
      'viber://chat?number=%2B639171234567',
    );
    expect(screen.getByTestId('contact-email-link')).toHaveAttribute(
      'href',
      'mailto:maria@example.com',
    );
    expect(screen.queryByTestId('contact-copy-button')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'maria@example.com' })).toHaveAttribute(
      'href',
      'mailto:maria@example.com',
    );
  });

  it('renders reactivation badges and Not Required endorsement for orientation reactivation', () => {
    renderWithClient(
      <RecruitmentTable
        applications={[
          createMockApplication({
            id: 'app-react-orient',
            full_name: 'Test Orientation Returnee',
            application_type: 'reactivation_orientation',
            current_step: 3,
          }),
          createMockApplication({
            id: 'app-react-full',
            full_name: 'Test Full Returnee',
            application_type: 'reactivation_full',
            current_step: 2,
          }),
          createMockApplication({
            id: 'app-role-upgrade',
            full_name: 'Test Dual Role Applicant',
            application_type: 'role_upgrade',
            source_member_role: 'Usher',
            current_step: 3,
          }),
        ]}
        onSelectApplication={vi.fn()}
      />,
    );

    expect(screen.getByText('Reactivation · Orientation')).toBeInTheDocument();
    expect(screen.getByText('Reactivation · Full')).toBeInTheDocument();
    expect(screen.getByText('Dual Role')).toBeInTheDocument();
    expect(screen.getByText('Not Required')).toBeInTheDocument();
  });

  it('wraps long applicant names instead of truncating them', () => {
    renderWithClient(
      <RecruitmentTable
        applications={[
          createMockApplication({
            id: 'app-long-name',
            full_name: 'Test Long Applicant Name De Los Santos-Villanueva',
            nickname: 'Test Nickname',
          }),
        ]}
        onSelectApplication={vi.fn()}
      />,
    );

    const nameEl = screen.getByText(
      'Test Long Applicant Name De Los Santos-Villanueva (Test Nickname)',
    );
    expect(nameEl).toHaveClass('break-words');
    expect(nameEl).not.toHaveClass('truncate');
  });

  it('renders on_hold and withdrawn badges and handles row selection', () => {
    const onSelectApplication = vi.fn();
    renderWithClient(
      <RecruitmentTable
        applications={[
          createMockApplication({
            id: 'app-hold',
            full_name: 'Test Hold Applicant',
            status: 'on_hold',
          }),
          createMockApplication({
            id: 'app-withdrawn',
            full_name: 'Test Withdrawn Applicant',
            status: 'withdrawn',
          }),
        ]}
        onSelectApplication={onSelectApplication}
      />,
    );

    expect(screen.getByText('on hold')).toBeInTheDocument();
    expect(screen.getByText('withdrawn')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('link', { name: 'test.applicant@example.com' })[0]);
    const contactWrapper = screen.getAllByTestId('contact-buttons')[0].parentElement;
    if (contactWrapper) fireEvent.click(contactWrapper);

    fireEvent.click(screen.getAllByRole('button', { name: /Review/i })[0]);
    expect(onSelectApplication).toHaveBeenCalledTimes(1);
  });
});
