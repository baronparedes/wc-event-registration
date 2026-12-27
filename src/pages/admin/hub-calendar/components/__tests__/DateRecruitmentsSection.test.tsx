import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ScheduledRecruitmentEntry } from '@/lib/domain/hub-calendar';

import { DateRecruitmentsSection } from '../selected-date-details/DateRecruitmentsSection';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

const sampleRecruitments: ScheduledRecruitmentEntry[] = [
  {
    transactionId: 'tx-1',
    applicationId: 'app-1',
    stepNumber: 2,
    stepKey: 'interview',
    attemptNumber: 1,
    status: 'scheduled',
    scheduledAt: '2026-12-27T09:00:00+08:00',
    isoDate: '2026-12-27',
    assignedReviewerName: 'Pastor Joel',
    fullName: 'Test Juan Dela Cruz',
    nickname: 'Test Juan',
    avatarObjectKey: null,
    desiredRole: 'Usher',
    confirmedRole: null,
    applicationStatus: 'active',
    createdAt: '2026-12-20T08:00:00+08:00',
  },
  {
    transactionId: 'tx-2',
    applicationId: 'app-2',
    stepNumber: 3,
    stepKey: 'orientation',
    attemptNumber: 1,
    status: 'completed',
    scheduledAt: '2026-12-27T11:30:00+08:00',
    isoDate: '2026-12-27',
    assignedReviewerName: null,
    fullName: 'Test Maria Clara',
    nickname: 'Test Maring',
    avatarObjectKey: null,
    desiredRole: 'Prayer Coach',
    confirmedRole: 'Backroom Support',
    applicationStatus: 'active',
    createdAt: '2026-12-21T08:00:00+08:00',
  },
];

describe('DateRecruitmentsSection', () => {
  it('renders empty state when there are no scheduled recruitments', () => {
    render(<DateRecruitmentsSection selectedRecruitments={[]} onSelectRecruitment={vi.fn()} />);

    expect(screen.getByText('Scheduled Recruitments')).toBeInTheDocument();
    expect(screen.getByText('No scheduled recruitment sessions on this date.')).toBeInTheDocument();
  });

  it('renders scheduled and completed recruitment sessions and invokes callback on click', () => {
    const onSelectRecruitment = vi.fn();

    render(
      <DateRecruitmentsSection
        selectedRecruitments={sampleRecruitments}
        onSelectRecruitment={onSelectRecruitment}
      />,
    );

    expect(screen.getByText('2 sessions')).toBeInTheDocument();
    expect(screen.getByText('Test Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.getByText('Step 2: Interview')).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();
    expect(screen.getByText('9:00 AM')).toBeInTheDocument();
    expect(screen.getByText('Usher')).toBeInTheDocument();
    expect(screen.getByText('Reviewer: Pastor Joel')).toBeInTheDocument();

    expect(screen.getByText('Test Maria Clara')).toBeInTheDocument();
    expect(screen.getByText('Step 3: Orientation')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('11:30 AM')).toBeInTheDocument();
    expect(screen.getByText('Backroom Support')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Test Juan Dela Cruz/i }));
    expect(onSelectRecruitment).toHaveBeenCalledWith(sampleRecruitments[0]);
  });

  it('renders In Progress badge for in_progress recruitment sessions', () => {
    render(
      <DateRecruitmentsSection
        selectedRecruitments={[
          {
            ...sampleRecruitments[0],
            transactionId: 'tx-in-progress',
            status: 'in_progress',
          },
        ]}
        onSelectRecruitment={vi.fn()}
      />,
    );

    expect(screen.getByText('1 session')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('shows Send Reminders button when permitted and open sessions exist', () => {
    const onSendReminders = vi.fn();

    render(
      <DateRecruitmentsSection
        selectedRecruitments={sampleRecruitments}
        onSelectRecruitment={vi.fn()}
        canSendReminders
        onSendReminders={onSendReminders}
      />,
    );

    const button = screen.getByRole('button', { name: /send reminders/i });
    fireEvent.click(button);
    expect(onSendReminders).toHaveBeenCalledTimes(1);
  });

  it('hides Send Reminders button when all sessions are completed', () => {
    render(
      <DateRecruitmentsSection
        selectedRecruitments={[sampleRecruitments[1]]}
        onSelectRecruitment={vi.fn()}
        canSendReminders
        onSendReminders={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /send reminders/i })).not.toBeInTheDocument();
  });

  it('shows Print All button when onPrintAll is provided and invokes callback on click', () => {
    const onPrintAll = vi.fn();

    render(
      <DateRecruitmentsSection
        selectedRecruitments={sampleRecruitments}
        onSelectRecruitment={vi.fn()}
        onPrintAll={onPrintAll}
      />,
    );

    const button = screen.getByRole('button', { name: /print all/i });
    fireEvent.click(button);
    expect(onPrintAll).toHaveBeenCalledTimes(1);
  });

  it('disables Print All button and shows Preparing label while printing', () => {
    render(
      <DateRecruitmentsSection
        selectedRecruitments={sampleRecruitments}
        onSelectRecruitment={vi.fn()}
        onPrintAll={vi.fn()}
        isPrintingAll
      />,
    );

    const button = screen.getByRole('button', { name: /preparing/i });
    expect(button).toBeDisabled();
  });
});
