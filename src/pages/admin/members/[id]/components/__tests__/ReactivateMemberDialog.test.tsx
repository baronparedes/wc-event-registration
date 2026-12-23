import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { MemberReactivationPolicyEvaluation } from '@/lib/domain/recruitment';

import { ReactivateMemberDialog } from '../ReactivateMemberDialog';

function createPolicy(
  overrides: Partial<MemberReactivationPolicyEvaluation> = {},
): MemberReactivationPolicyEvaluation {
  return {
    sundaysInactive: 5,
    neverAttended: false,
    referenceDateIso: '2026-11-15T09:00:00+08:00',
    tier: 'direct',
    orientationThreshold: 13,
    fullRecruitmentThreshold: 26,
    ...overrides,
  };
}

describe('ReactivateMemberDialog', () => {
  it('allows direct restore when member is within the orientation threshold', async () => {
    const user = userEvent.setup();
    const onDirectRestore = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();

    render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({ tier: 'direct', sundaysInactive: 5 })}
        isRestoring={false}
        isStartingReactivation={false}
        onDirectRestore={onDirectRestore}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={vi.fn()}
        onBypassReactivate={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText(/5 Sundays/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(onDirectRestore).toHaveBeenCalledTimes(1));
  });

  it('shows orientation requirement and triggers orientation reactivation', async () => {
    const user = userEvent.setup();
    const onStartOrientation = vi.fn().mockResolvedValue(undefined);

    render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({ tier: 'orientation_only', sundaysInactive: 18 })}
        isRestoring={false}
        isStartingReactivation={false}
        onDirectRestore={vi.fn()}
        onStartOrientation={onStartOrientation}
        onStartFullRecruitment={vi.fn()}
        onBypassReactivate={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText('Orientation Required Before Reactivation')).toBeInTheDocument();
    expect(screen.getByText('18 Sundays Inactive')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start Orientation Reactivation' }));
    await waitFor(() => expect(onStartOrientation).toHaveBeenCalledTimes(1));
  });

  it('shows full recruitment requirement and supports admin bypass with required reason', async () => {
    const user = userEvent.setup();
    const onBypassReactivate = vi.fn().mockResolvedValue(undefined);
    const onStartFullRecruitment = vi.fn();

    render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({ tier: 'full_recruitment', sundaysInactive: 30 })}
        isRestoring={false}
        isStartingReactivation={false}
        onDirectRestore={vi.fn()}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={onStartFullRecruitment}
        onBypassReactivate={onBypassReactivate}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText('Full Recruitment Required Before Reactivation')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Start Full Recruitment Application' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bypass Rule' }));

    // Attempting to submit without a reason shows validation error
    await user.click(screen.getByRole('button', { name: 'Bypass & Reactivate Now' }));
    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(onBypassReactivate).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Bypass Reason/i), 'Pastoral clearance approved');
    await user.click(screen.getByRole('button', { name: 'Bypass & Reactivate Now' }));

    await waitFor(() =>
      expect(onBypassReactivate).toHaveBeenCalledWith('Pastoral clearance approved'),
    );
  });

  it('triggers full recruitment callback and supports Back and Cancel in bypass mode', async () => {
    const user = userEvent.setup();
    const onStartFullRecruitment = vi.fn();
    const onCancel = vi.fn();

    render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({
          tier: 'full_recruitment',
          sundaysInactive: 30,
          neverAttended: true,
          referenceDateIso: null,
        })}
        isRestoring={false}
        isStartingReactivation={false}
        onDirectRestore={vi.fn()}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={onStartFullRecruitment}
        onBypassReactivate={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText(/No recorded Sunday service attendance/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bypass Rule' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Bypass Rule' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start Full Recruitment Application' }));
    expect(onStartFullRecruitment).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows active reactivation banner and View in Recruitment Pipeline button when already active', async () => {
    const user = userEvent.setup();
    const onViewActiveReactivation = vi.fn();
    const onCancel = vi.fn();

    render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({
          tier: 'orientation_only',
          sundaysInactive: 16,
          neverAttended: false,
          referenceDateIso: null,
        })}
        activeReactivation={{
          id: 'app-active',
          application_type: 'reactivation_orientation',
          current_step: 3,
          status: 'active',
          created_at: '2026-12-20T00:00:00Z',
        }}
        isRestoring={false}
        isStartingReactivation={false}
        onDirectRestore={vi.fn()}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={vi.fn()}
        onBypassReactivate={vi.fn()}
        onViewActiveReactivation={onViewActiveReactivation}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText('Reactivation Already In Progress')).toBeInTheDocument();
    expect(screen.getByText('Inactivity measured from member record')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View in Recruitment Pipeline/i }));
    expect(onViewActiveReactivation).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders loading labels when restoring or starting reactivation', () => {
    const { rerender } = render(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({ tier: 'direct', sundaysInactive: 1 })}
        isRestoring={true}
        isStartingReactivation={false}
        onDirectRestore={vi.fn()}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={vi.fn()}
        onBypassReactivate={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Restoring...' })).toBeDisabled();

    rerender(
      <ReactivateMemberDialog
        isOpen={true}
        memberFullName="Jane Doe"
        policy={createPolicy({ tier: 'orientation_only', sundaysInactive: 15 })}
        isRestoring={false}
        isStartingReactivation={true}
        onDirectRestore={vi.fn()}
        onStartOrientation={vi.fn()}
        onStartFullRecruitment={vi.fn()}
        onBypassReactivate={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Starting...' })).toBeDisabled();
  });
});
