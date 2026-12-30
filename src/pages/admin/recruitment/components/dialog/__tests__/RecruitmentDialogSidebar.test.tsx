import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RecruitmentApplication } from '@/lib/domain/recruitment';

import { RecruitmentDialogSidebar } from '../RecruitmentDialogSidebar';
import { isStep3CompletedInParallel } from '../pipelineStepUtils';

const baseApplication: RecruitmentApplication = {
  id: 'app-1',
  auth_user_id: null,
  email: 'applicant@example.com',
  first_name: 'Test First',
  middle_name: null,
  last_name: 'Test Last',
  full_name: 'Test Applicant',
  nickname: 'Test Nick',
  phone: '09171234567',
  date_of_birth: '1995-05-10',
  gender: 'Female',
  life_stage: 'Singles',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  personal_details: { occupation: 'Engineer' },
  emergency_contact: { name: 'Test Contact', phone: '09170000000', relation: 'Sibling' },
  application_history: { is_first_time_applicant: true },
  spiritual_background: {
    ccf_member_since: '2020-01-01',
    glc1_status: 'Completed',
    glc2_status: 'Ongoing',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2021-01-01',
    leader_name: 'Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09179999999',
    is_dgroup_leader: false,
  },
  applicant_attested_at: '2026-12-01T00:00:00Z',
  survey_answers: {},
  survey_score: 20,
  survey_total: 20,
  current_step: 4,
  status: 'active',
  dgroup_approval_id: null,
  vmt_registered: false,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  vmt_registered_at: null,
  vmt_verified_by: null,
  service_commitments: {},
  assigned_rfid_member_id: null,
  promoted_user_id: null,
  deployed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

describe('RecruitmentDialogSidebar', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders 9-Step Pipeline progress, step tabs, and Forms & Records micro-badges', async () => {
    const user = userEvent.setup();
    const onSelectStep = vi.fn();
    const onSelectRecord = vi.fn();

    render(
      <RecruitmentDialogSidebar
        application={baseApplication}
        activeView="pipeline"
        selectedStep={4}
        isStep3CompletedInParallel={false}
        endorsement={{ approval_id: 'appr-1', status: 'pending' }}
        transactionCount={5}
        onSelectStep={onSelectStep}
        onSelectRecord={onSelectRecord}
      />,
    );

    expect(screen.getByText('Step 4 of 9')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^observation$/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: /^observation$/i })).toHaveAttribute(
      'aria-current',
      'step',
    );

    expect(screen.getByText('20/20')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /^orientation$/i }));
    expect(onSelectStep).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole('tab', { name: /biblical survey/i }));
    expect(onSelectRecord).toHaveBeenCalledWith('survey');
  });

  it('shows Parallel badge on Step 3 when current step is 2 and hides Interview Form for reactivation_orientation', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          current_step: 2,
          application_type: 'reactivation_orientation',
        }}
        activeView="pipeline"
        selectedStep={2}
        isStep3CompletedInParallel={false}
        endorsement={{ approval_id: 'appr-1', status: 'approved' }}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getByText('Parallel')).toBeInTheDocument();
    expect(screen.getByText('Endorsed')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /interview form/i })).not.toBeInTheDocument();
  });

  it('renders Declined endorsement badge and Deployed progress label', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          status: 'deployed',
          current_step: 9,
          survey_total: 0,
        }}
        activeView="endorsement"
        selectedStep={9}
        isStep3CompletedInParallel={false}
        endorsement={{ approval_id: 'appr-1', status: 'rejected' }}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getByText('Deployed')).toBeInTheDocument();
    expect(screen.getByText('Declined')).toBeInTheDocument();
  });

  it('marks Steps 6, 7, and 8 as Skipped for role_upgrade when source_member_role is Usher', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          application_type: 'role_upgrade',
          source_member_role: 'Usher',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        }}
        activeView="pipeline"
        selectedStep={5}
        isStep3CompletedInParallel={false}
        endorsement={{ approval_id: 'appr-1', status: 'approved' }}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Skipped')).toHaveLength(3);
  });

  it('marks only Steps 7 and 8 as Skipped for role_upgrade when source_member_role is VMT Support', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          application_type: 'role_upgrade',
          source_member_role: 'VMT Support',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        }}
        activeView="pipeline"
        selectedStep={5}
        isStep3CompletedInParallel={false}
        endorsement={{ approval_id: 'appr-1', status: 'approved' }}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Skipped')).toHaveLength(2);
  });

  it('marks Steps 4-6 Skipped and hides Evaluation Form for IMT Support', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          confirmed_role: 'IMT Support',
          current_step: 7,
        }}
        activeView="pipeline"
        selectedStep={7}
        isStep3CompletedInParallel={false}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Skipped')).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: /evaluation form/i })).not.toBeInTheDocument();
  });

  it('marks Steps 5-6 Skipped and hides Evaluation Form for VMT Support', () => {
    render(
      <RecruitmentDialogSidebar
        application={{
          ...baseApplication,
          confirmed_role: 'VMT Support',
          current_step: 4,
        }}
        activeView="pipeline"
        selectedStep={4}
        isStep3CompletedInParallel={false}
        transactionCount={0}
        onSelectStep={vi.fn()}
        onSelectRecord={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Skipped')).toHaveLength(2);
    expect(screen.queryByRole('tab', { name: /evaluation form/i })).not.toBeInTheDocument();
  });

  it('detects Step 3 completed in parallel from latest attempt and timestamp', () => {
    expect(isStep3CompletedInParallel({ current_step: 3 }, [])).toBe(false);
    expect(
      isStep3CompletedInParallel({ current_step: 2 }, [
        {
          step_number: 3,
          attempt_number: 1,
          created_at: '2026-12-01T00:00:00Z',
          status: 'scheduled',
        },
        {
          step_number: 3,
          attempt_number: 2,
          created_at: '2026-12-02T00:00:00Z',
          status: 'completed',
        },
      ]),
    ).toBe(true);
    expect(
      isStep3CompletedInParallel({ current_step: 2 }, [
        {
          step_number: 3,
          attempt_number: 1,
          created_at: '2026-12-01T00:00:00Z',
          status: 'completed',
        },
        {
          step_number: 3,
          attempt_number: 1,
          created_at: '2026-12-02T00:00:00Z',
          status: 'scheduled',
        },
      ]),
    ).toBe(false);
  });
});
