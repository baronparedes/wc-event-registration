import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MemberNavigationLinks } from '../MemberNavigationLinks';

const { mockCan } = vi.hoisted(() => ({
  mockCan: vi.fn(),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: (permission: string) => mockCan(permission),
  }),
}));

describe('MemberNavigationLinks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders links to Profile, Service Attendance, Event History, and Form Submissions when canReadAdminData is granted', () => {
    mockCan.mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/admin/members/m1']}>
        <MemberNavigationLinks memberId="m1" />
      </MemoryRouter>,
    );

    const profileLink = screen.getByRole('link', { name: 'Member Profile' });
    const serviceAttendanceLink = screen.getByRole('link', { name: 'Service Attendance' });
    const eventHistoryLink = screen.getByRole('link', { name: 'Event History' });
    const formSubmissionsLink = screen.getByRole('link', { name: 'Form Submissions' });

    expect(profileLink).toHaveAttribute('href', '/admin/members/m1');
    expect(serviceAttendanceLink).toHaveAttribute('href', '/admin/members/m1/service-attendance');
    expect(eventHistoryLink).toHaveAttribute('href', '/admin/members/m1/event-history');
    expect(formSubmissionsLink).toHaveAttribute('href', '/admin/members/m1/form-submissions');
  });

  it('hides Form Submissions link when canReadAdminData is not granted', () => {
    mockCan.mockReturnValue(false);

    render(
      <MemoryRouter initialEntries={['/admin/members/m1']}>
        <MemberNavigationLinks memberId="m1" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Member Profile' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Service Attendance' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Event History' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Form Submissions' })).not.toBeInTheDocument();
  });
});
