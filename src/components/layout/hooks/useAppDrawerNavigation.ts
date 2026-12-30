import { type ComponentType, useMemo } from 'react';

import {
  BarChart3,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FormInput,
  Globe,
  Layers,
  LayoutDashboard,
  LogIn,
  QrCode,
  Settings,
  Sliders,
  User,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';

import { AiBrandIcon } from '@/components/ui';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import { useApprovalRequestsQuery, useMyAssignedApprovalsQuery } from '@/hooks/domain/approvals';
import { useAdminEventQuery } from '@/hooks/domain/events';
import { useAdminFormQuery } from '@/hooks/domain/forms';
import { useAdminMemberQuery, useCurrentProfileQuery } from '@/hooks/domain/members';
import { useMyRecruitmentAssignmentsQuery } from '@/hooks/domain/recruitment';
import { type AdminPermissionKey, type AdminRole, canAdminPerform } from '@/lib/domain/auth';

export type DrawerNavItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  badgeCount?: number;
};

export type UseAppDrawerNavigationProps = {
  isAuthenticated: boolean;
  hasSession?: boolean;
  adminRole?: AdminRole | null;
  permissions?: readonly AdminPermissionKey[];
  currentUserLabel?: string | null;
};

export function getEventIdFromPath(pathname: string): string | null {
  if (
    pathname === ROUTE_PATHS.adminEventNew ||
    pathname.startsWith(`${ROUTE_PATHS.adminEventNew}/`)
  ) {
    return null;
  }

  const eventRouteMatch = pathname.match(/^\/admin\/events\/([^/]+)/);
  return eventRouteMatch?.[1] ?? null;
}

export function getFormIdFromPath(pathname: string): string | null {
  if (
    pathname === ROUTE_PATHS.adminFormNew ||
    pathname.startsWith(`${ROUTE_PATHS.adminFormNew}/`)
  ) {
    return null;
  }

  const formRouteMatch = pathname.match(/^\/admin\/forms\/([^/]+)/);
  return formRouteMatch?.[1] ?? null;
}

export function getMemberIdFromPath(pathname: string): string | null {
  if (
    pathname === ROUTE_PATHS.adminMembersDashboard ||
    pathname.startsWith(`${ROUTE_PATHS.adminMembersDashboard}/`) ||
    pathname === ROUTE_PATHS.adminMembersExcuses ||
    pathname.startsWith(`${ROUTE_PATHS.adminMembersExcuses}/`) ||
    pathname === ROUTE_PATHS.adminMembersImport ||
    pathname.startsWith(`${ROUTE_PATHS.adminMembersImport}/`)
  ) {
    return null;
  }

  const memberRouteMatch = pathname.match(/^\/admin\/members\/([^/]+)/);
  const candidate = memberRouteMatch?.[1] ?? null;
  if (
    !candidate ||
    candidate === 'dashboard' ||
    candidate === 'excuses' ||
    candidate === 'import'
  ) {
    return null;
  }
  return candidate;
}

export function useAppDrawerNavigation({
  isAuthenticated,
  hasSession = isAuthenticated,
  adminRole = null,
  permissions,
  currentUserLabel = null,
}: UseAppDrawerNavigationProps) {
  const location = useLocation();
  const eventId = getEventIdFromPath(location.pathname);
  const formId = getFormIdFromPath(location.pathname);
  const memberId = getMemberIdFromPath(location.pathname);

  const { data: selectedEvent } = useAdminEventQuery(eventId ?? undefined);
  const { data: selectedForm } = useAdminFormQuery(formId ?? undefined);
  const { data: selectedMember } = useAdminMemberQuery(memberId ?? undefined);
  const { data: currentProfile } = useCurrentProfileQuery();

  const canWrite = canAdminPerform(permissions, 'canWriteAdminData');
  const canRead = canAdminPerform(permissions, 'canReadAdminData');
  const canAccessRecruitment = canAdminPerform(permissions, [
    'canReviewRecruitment',
    'canManageRecruitment',
    'canOverrideRecruitmentDetails',
  ]);
  const canReadMembers = canAdminPerform(permissions, 'canReadAdminMemberData');
  const canAccessCheckIn = canAdminPerform(permissions, 'canAccessAttendanceCheckIn');
  const canReadDashboard = canAdminPerform(permissions, 'canReadDashboard');
  const canManageServices = canAdminPerform(permissions, 'canManageServices');

  const hasAdminApprovalsAccess = isAuthenticated && canRead;
  const showMyApprovalsLink = hasSession && !hasAdminApprovalsAccess;

  const { data: myAssignedApprovals = [] } = useMyAssignedApprovalsQuery(showMyApprovalsLink);
  const pendingMyApprovalsCount = myAssignedApprovals.filter((r) => r.status === 'pending').length;

  const { data: myAssignments = [] } = useMyRecruitmentAssignmentsQuery(hasSession);
  const upcomingMyAssignmentsCount = myAssignments.filter(
    (item) => item.assignment_bucket === 'upcoming',
  ).length;

  const { data: pendingAdminApprovals = [] } = useApprovalRequestsQuery(
    { status: 'pending' },
    { enabled: hasAdminApprovalsAccess },
  );
  const pendingAdminApprovalsCount = pendingAdminApprovals.length;

  const hasProfileAccess = hasSession && Boolean(currentProfile);
  const displayName = currentProfile?.full_name ?? currentUserLabel;
  const avatarObjectKey = currentProfile?.avatar_object_key;
  const roleLabel = adminRole ? `(${adminRole})` : '';

  const mainNavItems = useMemo<DrawerNavItem[]>(() => {
    const items: DrawerNavItem[] = [
      {
        to: ROUTE_PATHS.home,
        label: 'Hub',
        icon: LayoutDashboard,
      },
    ];

    if (hasProfileAccess) {
      items.push({
        to: ROUTE_PATHS.profile,
        label: 'My Profile',
        icon: User,
      });
    }

    if (hasSession) {
      items.push({
        to: ROUTE_PATHS.assignments,
        label: 'My Assignments',
        icon: ClipboardCheck,
        badgeCount: upcomingMyAssignmentsCount > 0 ? upcomingMyAssignmentsCount : undefined,
      });
    }

    if (showMyApprovalsLink) {
      items.push({
        to: ROUTE_PATHS.approvals,
        label: 'My Approvals',
        icon: CheckSquare,
        badgeCount: pendingMyApprovalsCount > 0 ? pendingMyApprovalsCount : undefined,
      });
    }

    if (!hasSession) {
      items.push({
        to: ROUTE_PATHS.login,
        label: 'Sign In',
        icon: LogIn,
      });
    }

    return items;
  }, [
    hasProfileAccess,
    hasSession,
    showMyApprovalsLink,
    pendingMyApprovalsCount,
    upcomingMyAssignmentsCount,
  ]);

  const adminNavItems = useMemo<DrawerNavItem[]>(() => {
    if (!isAuthenticated) return [];

    const items: DrawerNavItem[] = [];

    if (canReadDashboard) {
      items.push({
        to: ROUTE_PATHS.adminHubCalendar,
        label: 'Hub Calendar',
        icon: CalendarDays,
      });
    }

    if (canRead) {
      items.push({
        to: ROUTE_PATHS.adminApprovals,
        label: 'Approvals',
        icon: CheckSquare,
        badgeCount: pendingAdminApprovalsCount > 0 ? pendingAdminApprovalsCount : undefined,
      });
    }

    if (canAccessRecruitment) {
      items.push({
        to: ROUTE_PATHS.adminRecruitment,
        label: 'Recruitment',
        icon: UserPlus,
      });
    }

    if (canRead || canAccessCheckIn) {
      items.push({
        to: ROUTE_PATHS.adminEvents,
        label: 'Manage Events',
        icon: Calendar,
      });
    }

    if (canRead) {
      items.push({
        to: ROUTE_PATHS.adminForms,
        label: 'Manage Forms',
        icon: ClipboardList,
      });
    }

    if (canReadMembers) {
      items.push({
        to: ROUTE_PATHS.adminMembers,
        label: 'Manage Members',
        icon: Users,
      });
    }

    if (canManageServices) {
      items.push({
        to: ROUTE_PATHS.adminServices,
        label: 'Manage Services',
        icon: Layers,
      });
    }

    if (canWrite) {
      items.push({
        to: ROUTE_PATHS.adminSettings,
        label: 'Settings',
        icon: Settings,
      });
    }

    if (canRead) {
      items.push({
        to: ROUTE_PATHS.adminChat,
        label: 'Chat with Hub AI',
        icon: AiBrandIcon,
      });
    }

    return items;
  }, [
    isAuthenticated,
    canReadDashboard,
    canRead,
    canWrite,
    canAccessRecruitment,
    canAccessCheckIn,
    canReadMembers,
    canManageServices,
    pendingAdminApprovalsCount,
  ]);

  const eventWorkspaceNavItems = useMemo<DrawerNavItem[]>(() => {
    if (!eventId) return [];

    const items: DrawerNavItem[] = [];

    if (canWrite) {
      items.push({
        to: toRoute('adminEventDetail', { id: eventId }),
        label: 'Manage Event',
        icon: Settings,
      });
      items.push({
        to: toRoute('adminEventFields', { id: eventId }),
        label: 'Manage Registration Fields',
        icon: FormInput,
      });
    }

    if (canRead) {
      items.push({
        to: toRoute('adminRegistrations', { id: eventId }),
        label: 'Manage Registrations',
        icon: ClipboardList,
      });
      items.push({
        to: toRoute('adminPublicRegistrations', { id: eventId }),
        label: 'Manage Public Registrations',
        icon: Globe,
      });
    }

    if (canWrite) {
      items.push({
        to: toRoute('adminEventAttendance', { id: eventId }),
        label: 'Manage Attendance',
        icon: UserCheck,
      });
    }

    return items;
  }, [eventId, canWrite, canRead]);

  const attendanceNavItems = useMemo<DrawerNavItem[]>(() => {
    if (!eventId) return [];

    const items: DrawerNavItem[] = [];

    if (canAccessCheckIn) {
      items.push({
        to: toRoute('adminAttendanceCheckIn', { id: eventId }),
        label: 'Check-In',
        icon: QrCode,
      });
    }

    if (canWrite) {
      items.push({
        to: toRoute('adminAttendanceFields', { id: eventId }),
        label: 'Attendance Fields',
        icon: Sliders,
      });
    }

    if (canRead) {
      items.push({
        to: toRoute('adminAttendanceData', { id: eventId }),
        label: 'Attendee Details',
        icon: Users,
      });
      items.push({
        to: toRoute('adminAttendanceDashboard', { id: eventId }),
        label: 'Attendance Dashboard',
        icon: BarChart3,
      });
    }

    if (canWrite) {
      items.push({
        to: toRoute('adminAttendanceUnregisteredMembers', { id: eventId }),
        label: 'Unregistered Members',
        icon: UserX,
      });
    }

    return items;
  }, [eventId, canAccessCheckIn, canWrite, canRead]);

  const formWorkspaceNavItems = useMemo<DrawerNavItem[]>(() => {
    if (!formId) return [];

    const items: DrawerNavItem[] = [];

    if (canWrite) {
      items.push({
        to: toRoute('adminFormDetail', { id: formId }),
        label: 'Manage Form',
        icon: Settings,
      });
      items.push({
        to: toRoute('adminFormFields', { id: formId }),
        label: 'Manage Form Fields',
        icon: FormInput,
      });
    }

    if (canRead) {
      items.push({
        to: toRoute('adminFormSubmissions', { id: formId }),
        label: 'Manage Submissions',
        icon: ClipboardList,
      });
    }

    return items;
  }, [formId, canWrite, canRead]);

  const memberWorkspaceNavItems = useMemo<DrawerNavItem[]>(() => {
    if (!memberId) return [];

    const items: DrawerNavItem[] = [];

    if (canReadMembers) {
      items.push({
        to: toRoute('adminMemberDetail', { id: memberId }),
        label: 'Edit Member',
        icon: Settings,
      });
      items.push({
        to: toRoute('adminMemberServiceAttendance', { id: memberId }),
        label: 'Service Attendance',
        icon: UserCheck,
      });
      items.push({
        to: toRoute('adminMemberEventHistory', { id: memberId }),
        label: 'Event History',
        icon: Calendar,
      });
      if (canRead) {
        items.push({
          to: toRoute('adminMemberFormSubmissions', { id: memberId }),
          label: 'Form Submissions',
          icon: ClipboardList,
        });
      }
    }

    return items;
  }, [memberId, canReadMembers, canRead]);

  return {
    mainNavItems,
    adminNavItems,
    eventWorkspaceNavItems,
    attendanceNavItems,
    formWorkspaceNavItems,
    memberWorkspaceNavItems,
    eventId,
    selectedEvent,
    formId,
    selectedForm,
    memberId,
    selectedMember,
    hasProfileAccess,
    displayName,
    avatarObjectKey,
    roleLabel,
  };
}
