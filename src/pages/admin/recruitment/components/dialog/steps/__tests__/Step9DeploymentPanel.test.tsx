import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RecruitmentApplication } from '@/lib/domain/recruitment';

import { Step9DeploymentPanel } from '../Step9DeploymentPanel';

function renderWithQueryClient(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return {
    ...utils,
    rerender: (nextUi: ReactNode) =>
      utils.rerender(<QueryClientProvider client={queryClient}>{nextUi}</QueryClientProvider>),
  };
}

const baseApplication: RecruitmentApplication = {
  id: 'app-step9-1',
  auth_user_id: null,
  email: 'test.applicant@example.com',
  first_name: 'Test',
  middle_name: null,
  last_name: 'Test Volunteer',
  full_name: 'Test Volunteer',
  nickname: 'Test',
  phone: '09171234567',
  date_of_birth: '1995-01-01',
  gender: 'Male',
  life_stage: 'Single',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  personal_details: { occupation: 'Engineer' },
  emergency_contact: { name: 'Test Contact', phone: '09170000000', relation: 'Sibling' },
  application_history: { is_first_time_applicant: true },
  spiritual_background: {
    ccf_member_since: '2022 Jan',
    glc1_status: 'Completed',
    glc2_status: 'None',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2022 Jan',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09171111111',
    is_dgroup_leader: false,
  },
  applicant_attested_at: '2026-12-01T00:00:00Z',
  survey_answers: {},
  survey_score: 20,
  survey_total: 20,
  current_step: 9,
  status: 'active',
  dgroup_approval_id: 'appr-1',
  dgroup_approval_status: 'approved',
  vmt_registered: true,
  ccf_vmt_id: 'VMT-100',
  ccf_vmt_date: '2026-12-01',
  vmt_registered_at: '2026-12-01T00:00:00Z',
  vmt_verified_by: null,
  service_commitments: { first_sunday: ['9AM'] },
  assigned_rfid_member_id: 'RFID-100',
  application_type: 'new',
  reactivating_user_id: null,
  source_member_role: null,
  promoted_user_id: null,
  deployed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

describe('Step9DeploymentPanel', () => {
  it('renders dual-role deployment summary and triggers deploy for role_upgrade', () => {
    const onRequestDeploy = vi.fn();
    renderWithQueryClient(
      <Step9DeploymentPanel
        application={{
          ...baseApplication,
          application_type: 'role_upgrade',
          source_member_role: 'Usher',
          assigned_rfid_member_id: null,
        }}
        confirmedRole="Prayer Coach"
        isFutureStep={false}
        canDeploy
        isPendingDeploy={false}
        onJumpToActive={vi.fn()}
        onRequestDeploy={onRequestDeploy}
      />,
    );

    expect(screen.getByText(/Test Volunteer \(Usher \/ Prayer Coach\)/)).toBeInTheDocument();
    expect(screen.getByText(/Preserved from existing profile/)).toBeInTheDocument();
    expect(screen.queryByText('Sunday Availability')).not.toBeInTheDocument();

    const deployButton = screen.getByRole('button', { name: 'Deploy Dual Role Upgrade' });
    expect(deployButton).toBeEnabled();
    fireEvent.click(deployButton);
    expect(onRequestDeploy).toHaveBeenCalledTimes(1);
  });

  it('renders orientation reactivation copy and button label', () => {
    renderWithQueryClient(
      <Step9DeploymentPanel
        application={{
          ...baseApplication,
          application_type: 'reactivation_orientation',
          assigned_rfid_member_id: null,
        }}
        confirmedRole="Usher"
        isFutureStep={false}
        canDeploy
        isPendingDeploy={false}
        onJumpToActive={vi.fn()}
        onRequestDeploy={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Reactivate Welcome Center Member' })).toBeEnabled();
  });

  it('renders locked state, non-deployer notice, and deployed state', () => {
    const onJump = vi.fn();
    const { rerender } = renderWithQueryClient(
      <Step9DeploymentPanel
        application={{ ...baseApplication, current_step: 5 }}
        confirmedRole="Prayer Coach"
        isFutureStep
        canDeploy
        isPendingDeploy={false}
        onJumpToActive={onJump}
        onRequestDeploy={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Go to Active Step \(5\)/i })).toBeInTheDocument();

    rerender(
      <Step9DeploymentPanel
        application={baseApplication}
        confirmedRole="Prayer Coach"
        isFutureStep={false}
        canDeploy={false}
        isPendingDeploy={false}
        onJumpToActive={onJump}
        onRequestDeploy={vi.fn()}
      />,
    );
    expect(screen.getByText(/reserved for Admins and SLODs/i)).toBeInTheDocument();

    rerender(
      <Step9DeploymentPanel
        application={{
          ...baseApplication,
          status: 'deployed',
          deployed_at: '2026-12-20T09:00:00Z',
        }}
        confirmedRole="Prayer Coach"
        isFutureStep={false}
        canDeploy
        isPendingDeploy={false}
        onJumpToActive={onJump}
        onRequestDeploy={vi.fn()}
      />,
    );
    expect(screen.getByText(/Deployed on/i)).toBeInTheDocument();
  });
});
