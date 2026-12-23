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
});
