/* eslint-disable react-refresh/only-export-components */
import { type ComponentType, type ReactElement, Suspense, lazy, useEffect, useRef } from 'react';

import { WifiOff } from 'lucide-react';
import {
  Navigate,
  Outlet,
  createBrowserRouter,
  matchPath,
  redirect,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { Button, Skeleton } from '@/components/ui';
import {
  APP_ROUTE_DEFINITIONS,
  type AppRouteDefinition,
  type AppRouteKey,
  ROUTE_PATHS,
} from '@/config/constants';
import type { AdminPermissionKey } from '@/lib/domain/auth';

import { RouteErrorBoundary } from '../components/RouteErrorBoundary';
import { AppShell } from '../components/layout';
import { useAdminAuthQuery } from '../hooks/domain/auth';
import { useOnlineStatus } from '../hooks/utils';

/* c8 ignore start */
const HomePage = lazy(() =>
  import('../pages/home').then((module) => ({ default: module.HomePage })),
);
const HelloCarouselPage = lazy(() =>
  import('../pages/hello').then((module) => ({ default: module.HelloCarouselPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('../pages/privacy').then((module) => ({ default: module.PrivacyPolicyPage })),
);
const TermsOfServicePage = lazy(() =>
  import('../pages/terms').then((module) => ({ default: module.TermsOfServicePage })),
);
const EventRegistrationPage = lazy(() =>
  import('../pages/events/[slug]/register').then((module) => ({
    default: module.EventRegistrationPage,
  })),
);
const EventCountdownPage = lazy(() =>
  import('../pages/events/[slug]/countdown').then((module) => ({
    default: module.EventCountdownPage,
  })),
);
const PublicEventRegistrationPage = lazy(() =>
  import('../pages/events/[slug]/register-public').then((module) => ({
    default: module.PublicEventRegistrationPage,
  })),
);
const FormSubmissionPage = lazy(() =>
  import('../pages/forms/[slug]/submit').then((module) => ({
    default: module.FormSubmissionPage,
  })),
);
const LoginPage = lazy(() =>
  import('../pages/login').then((module) => ({ default: module.LoginPage })),
);
const ProfilePage = lazy(() =>
  import('../pages/profile').then((module) => ({ default: module.ProfilePage })),
);
const MyAssignmentsPage = lazy(() =>
  import('../pages/assignments').then((module) => ({ default: module.MyAssignmentsPage })),
);
const RecruitmentInterviewWizardPage = lazy(() =>
  import('../pages/recruitment/interview').then((module) => ({
    default: module.InterviewWizardPage,
  })),
);
const RecruitmentEvaluationWizardPage = lazy(() =>
  import('../pages/recruitment/evaluation').then((module) => ({
    default: module.EvaluationWizardPage,
  })),
);
const MyApprovalsPage = lazy(() =>
  import('../pages/approvals').then((module) => ({ default: module.MyApprovalsPage })),
);
const ExcuseRequestPage = lazy(() =>
  import('../pages/excuse-request').then((module) => ({ default: module.ExcuseRequestPage })),
);
const LongLeaveRequestPage = lazy(() =>
  import('../pages/long-leave-request').then((module) => ({
    default: module.LongLeaveRequestPage,
  })),
);
const AdminHubCalendarPage = lazy(() =>
  import('../pages/admin/hub-calendar').then((module) => ({
    default: module.AdminHubCalendarPage,
  })),
);
const AdminUserRolesPage = lazy(() =>
  import('../pages/admin/settings/roles').then((module) => ({
    default: module.AdminUserRolesPage,
  })),
);
const AdminMembersPage = lazy(() =>
  import('../pages/admin/members').then((module) => ({ default: module.AdminMembersPage })),
);
const AdminMembersDashboardPage = lazy(() =>
  import('../pages/admin/members/dashboard').then((module) => ({
    default: module.AdminMembersDashboardPage,
  })),
);
const AdminMembersExcusesPage = lazy(() =>
  import('../pages/admin/members/excuses').then((module) => ({
    default: module.AdminMembersExcusesPage,
  })),
);
const AdminMembersImportPage = lazy(() =>
  import('../pages/admin/members/import/index').then((module) => ({
    default: module.AdminMembersImportPage,
  })),
);
const AdminMemberDetailPage = lazy(() =>
  import('../pages/admin/members/[id]').then((module) => ({
    default: module.AdminMemberDetailPage,
  })),
);
const AdminMemberServiceAttendancePage = lazy(() =>
  import('../pages/admin/members/[id]/service-attendance').then((module) => ({
    default: module.AdminMemberServiceAttendancePage,
  })),
);
const AdminChatPage = lazy(() =>
  import('@/pages/admin/chat').then((module) => ({ default: module.AdminChatPage })),
);
const AdminServicesPage = lazy(() =>
  import('../pages/admin/services').then((module) => ({
    default: module.AdminServicesPage,
  })),
);
const AdminServiceAttendanceMigrationPage = lazy(() =>
  import('../pages/admin/services/attendance/migration').then((module) => ({
    default: module.AdminServiceAttendanceMigrationPage,
  })),
);
const AdminNotificationsPage = lazy(() =>
  import('../pages/admin/settings/notifications').then((module) => ({
    default: module.AdminNotificationsPage,
  })),
);
const AdminNotificationsDashboardPage = lazy(() =>
  import('../pages/admin/settings/notifications/dashboard').then((module) => ({
    default: module.AdminNotificationsDashboardPage,
  })),
);
const AdminSundayRemindersPage = lazy(() =>
  import('../pages/admin/settings/notifications/sunday').then((module) => ({
    default: module.AdminSundayRemindersPage,
  })),
);
const AdminSettingsPage = lazy(() =>
  import('../pages/admin/settings').then((module) => ({
    default: module.AdminSettingsPage,
  })),
);
const AdminSettingsEmailTemplatesPage = lazy(() =>
  import('../pages/admin/settings/email-templates').then((module) => ({
    default: module.EmailTemplatesPage,
  })),
);
const AdminApprovalsPage = lazy(() =>
  import('../pages/admin/approvals').then((module) => ({
    default: module.AdminApprovalsPage,
  })),
);
const ApprovalReviewPage = lazy(() =>
  import('../pages/approvals/review/[token]').then((module) => ({
    default: module.ApprovalReviewPage,
  })),
);
const RecruitmentProgressPage = lazy(() =>
  import('../pages/recruitment').then((module) => ({
    default: module.RecruitmentProgressPage,
  })),
);
const RecruitmentApplyPage = lazy(() =>
  import('../pages/recruitment/apply').then((module) => ({
    default: module.RecruitmentApplyPage,
  })),
);
const AdminRecruitmentPage = lazy(() =>
  import('../pages/admin/recruitment').then((module) => ({
    default: module.AdminRecruitmentPage,
  })),
);
const AdminRecruitmentImportPage = lazy(() =>
  import('../pages/admin/recruitment/import').then((module) => ({
    default: module.AdminRecruitmentImportPage,
  })),
);
const AdminRecruitmentOverridesPage = lazy(() =>
  import('../pages/admin/recruitment/overrides').then((module) => ({
    default: module.AdminRecruitmentOverridesPage,
  })),
);
const AdminRecruitmentEndorsementOverridePage = lazy(() =>
  import('../pages/admin/recruitment/overrides/endorsement').then((module) => ({
    default: module.AdminRecruitmentEndorsementOverridePage,
  })),
);
const AdminRecruitmentSettingsPage = lazy(() =>
  import('../pages/admin/settings/recruitment').then((module) => ({
    default: module.AdminRecruitmentSettingsPage,
  })),
);
const AdminSystemSettingsPage = lazy(() =>
  import('../pages/admin/settings/system').then((module) => ({
    default: module.AdminSystemSettingsPage,
  })),
);
const AdminConnectedAppsPage = lazy(() =>
  import('../pages/admin/settings/connected-apps').then((module) => ({
    default: module.AdminConnectedAppsPage,
  })),
);
const AdminAuditLogsPage = lazy(() =>
  import('../pages/admin/settings/audit-logs').then((module) => ({
    default: module.AdminAuditLogsPage,
  })),
);
const ConnectAppPage = lazy(() =>
  import('../pages/connect').then((module) => ({
    default: module.ConnectAppPage,
  })),
);

const AdminEventsPage = lazy(() =>
  import('../pages/admin/events').then((module) => ({ default: module.AdminEventsPage })),
);
const AdminNewEventPage = lazy(() =>
  import('../pages/admin/events/new').then((module) => ({ default: module.AdminNewEventPage })),
);
const AdminEditEventPage = lazy(() =>
  import('../pages/admin/events/[id]').then((module) => ({ default: module.AdminEditEventPage })),
);
const AdminEventFieldsPage = lazy(() =>
  import('../pages/admin/events/[id]/fields').then((module) => ({
    default: module.AdminEventFieldsPage,
  })),
);
const AdminEventAttendancePage = lazy(() =>
  import('../pages/admin/events/[id]/attendance').then((module) => ({
    default: module.AdminEventAttendancePage,
  })),
);
const AdminAttendanceFieldsPage = lazy(() =>
  import('../pages/admin/events/[id]/attendance/fields').then((module) => ({
    default: module.AdminAttendanceFieldsPage,
  })),
);
const AdminAttendanceDataPage = lazy(() =>
  import('../pages/admin/events/[id]/attendance/data').then((module) => ({
    default: module.AdminAttendanceDataPage,
  })),
);
const AdminAttendanceDataBulkUploadPage = lazy(() =>
  import('../pages/admin/events/[id]/attendance/data/bulk-upload').then((module) => ({
    default: module.AdminAttendanceDataBulkUploadPage,
  })),
);
const AdminAttendanceCheckInPage = lazy(() =>
  import('../pages/admin/events/[id]/attendance/check-in').then((module) => ({
    default: module.AdminAttendanceCheckInPage,
  })),
);
const AdminAttendanceDashboardPage = lazy(() =>
  import('../pages/admin/events/[id]/attendance/dashboard').then((module) => ({
    default: module.AdminAttendanceDashboardPage,
  })),
);
const AdminAttendanceUnregisteredMembersPage = lazy(() =>
  import('../pages/admin/events/[id]/registrations/unregistered-members').then((module) => ({
    default: module.AdminUnregisteredMembersPage,
  })),
);
const AdminRegistrationsPage = lazy(() =>
  import('../pages/admin/events/[id]/registrations').then((module) => ({
    default: module.AdminRegistrationsPage,
  })),
);
const AdminRegistrationsBulkUploadPage = lazy(() =>
  import('../pages/admin/events/[id]/registrations/bulk-upload').then((module) => ({
    default: module.AdminRegistrationsBulkUploadPage,
  })),
);
const AdminPublicRegistrationsPage = lazy(() =>
  import('../pages/admin/events/[id]/public-registrations').then((module) => ({
    default: module.AdminPublicRegistrationsPage,
  })),
);
const AdminPublicRegistrationsBulkUploadPage = lazy(() =>
  import('../pages/admin/events/[id]/public-registrations/bulk-upload').then((module) => ({
    default: module.AdminPublicRegistrationsBulkUploadPage,
  })),
);
const AdminPublicRegistrationDetailPage = lazy(() =>
  import('../pages/admin/events/[id]/public-registrations/[registration_id]').then((module) => ({
    default: module.AdminPublicRegistrationDetailPage,
  })),
);
const AdminRegistrationDetailPage = lazy(() =>
  import('../pages/admin/events/[id]/registrations/[registration_id]').then((module) => ({
    default: module.AdminRegistrationDetailPage,
  })),
);
const AdminRegistrationNamesPage = lazy(() =>
  import('../pages/admin/events/[id]/registrations/names').then((module) => ({
    default: module.AdminRegistrationNamesPage,
  })),
);
const AdminFormsPage = lazy(() =>
  import('../pages/admin/forms').then((module) => ({ default: module.AdminFormsPage })),
);
const AdminNewFormPage = lazy(() =>
  import('../pages/admin/forms/new').then((module) => ({ default: module.AdminNewFormPage })),
);
const AdminEditFormPage = lazy(() =>
  import('../pages/admin/forms/[id]').then((module) => ({ default: module.AdminEditFormPage })),
);
const AdminFormFieldsPage = lazy(() =>
  import('../pages/admin/forms/[id]/fields').then((module) => ({
    default: module.AdminFormFieldsPage,
  })),
);
const AdminFormPreviewPage = lazy(() =>
  import('../pages/admin/forms/[id]/preview').then((module) => ({
    default: module.AdminFormPreviewPage,
  })),
);
const AdminEventPreviewPage = lazy(() =>
  import('../pages/admin/events/[id]/preview').then((module) => ({
    default: module.AdminEventPreviewPage,
  })),
);
const AdminFormSubmissionsPage = lazy(() =>
  import('../pages/admin/forms/[id]/submissions').then((module) => ({
    default: module.AdminFormSubmissionsPage,
  })),
);
const NotFoundPage = lazy(() =>
  import('../pages/not-found').then((module) => ({ default: module.NotFoundPage })),
);
const AdminMemberEventHistoryPage = lazy(() =>
  import('../pages/admin/members/[id]/event-history').then((module) => ({
    default: module.AdminMemberEventHistoryPage,
  })),
);
const AdminMemberFormSubmissionsPage = lazy(() =>
  import('../pages/admin/members/[id]/form-submissions').then((module) => ({
    default: module.AdminMemberFormSubmissionsPage,
  })),
);
const AdminServiceAttendanceDataPage = lazy(() =>
  import('../pages/admin/services/attendance/data').then((module) => ({
    default: module.AdminServiceAttendanceDataPage,
  })),
);
const AdminServiceAttendanceCommitmentPage = lazy(() =>
  import('../pages/admin/services/attendance/commitment').then((module) => ({
    default: module.AdminServiceAttendanceCommitmentPage,
  })),
);
const AdminServiceAttendanceForecastPage = lazy(() =>
  import('../pages/admin/services/attendance/forecast').then((module) => ({
    default: module.AdminServiceAttendanceForecastPage,
  })),
);
/* c8 ignore stop */

function RouteLoadingFallback() {
  return (
    <section className="mx-auto max-w-4xl space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-sm">
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    </section>
  );
}

function LazyRoute({ children }: { children: ReactElement }) {
  return <Suspense fallback={<RouteLoadingFallback />}>{children}</Suspense>;
}

function ResponsiveShellLayout() {
  return <AppShell />;
}

function isOfflineSupportedPath(pathname: string): boolean {
  return Boolean(
    matchPath({ path: ROUTE_PATHS.adminEventAttendanceDataPattern, end: true }, pathname) ||
    matchPath({ path: ROUTE_PATHS.adminEventAttendanceCheckInPattern, end: true }, pathname),
  );
}

const routeComponents: Record<AppRouteKey, ComponentType> = {
  home: HomePage,
  adminHubCalendar: AdminHubCalendarPage,
  hello: HelloCarouselPage,
  privacy: PrivacyPolicyPage,
  privacyPolicy: PrivacyPolicyPage,
  terms: TermsOfServicePage,
  termsOfService: TermsOfServicePage,
  eventRegister: EventRegistrationPage,
  eventPublicRegister: PublicEventRegistrationPage,
  eventCountdown: EventCountdownPage,
  login: LoginPage,
  profile: ProfilePage,
  assignments: MyAssignmentsPage,
  approvals: MyApprovalsPage,
  excuseRequest: ExcuseRequestPage,
  longLeaveRequest: LongLeaveRequestPage,
  adminUserRoles: AdminUserRolesPage,
  adminMembers: AdminMembersPage,
  adminMembersDashboard: AdminMembersDashboardPage,
  adminMembersExcuses: AdminMembersExcusesPage,
  adminMembersImport: AdminMembersImportPage,
  adminMemberDetail: AdminMemberDetailPage,
  adminMemberServiceAttendance: AdminMemberServiceAttendancePage,
  adminMemberEventHistory: AdminMemberEventHistoryPage,
  adminMemberFormSubmissions: AdminMemberFormSubmissionsPage,
  adminChat: AdminChatPage,
  adminEvents: AdminEventsPage,
  adminEventNew: AdminNewEventPage,
  adminEventDetail: AdminEditEventPage,
  adminEventFields: AdminEventFieldsPage,
  adminEventPreview: AdminEventPreviewPage,
  adminEventAttendance: AdminEventAttendancePage,
  adminAttendanceFields: AdminAttendanceFieldsPage,
  adminAttendanceData: AdminAttendanceDataPage,
  adminAttendanceDataBulkUpload: AdminAttendanceDataBulkUploadPage,
  adminAttendanceCheckIn: AdminAttendanceCheckInPage,
  adminAttendanceDashboard: AdminAttendanceDashboardPage,
  adminAttendanceUnregisteredMembers: AdminAttendanceUnregisteredMembersPage,
  adminRegistrationsBulkUpload: AdminRegistrationsBulkUploadPage,
  adminRegistrations: AdminRegistrationsPage,
  adminPublicRegistrationDetail: AdminPublicRegistrationDetailPage,
  adminPublicRegistrations: AdminPublicRegistrationsPage,
  adminPublicRegistrationsBulkUpload: AdminPublicRegistrationsBulkUploadPage,
  adminRegistrationDetail: AdminRegistrationDetailPage,
  adminRegistrationNames: AdminRegistrationNamesPage,
  adminForms: AdminFormsPage,
  adminFormNew: AdminNewFormPage,
  adminFormDetail: AdminEditFormPage,
  adminFormFields: AdminFormFieldsPage,
  adminFormPreview: AdminFormPreviewPage,
  adminFormSubmissions: AdminFormSubmissionsPage,
  formSubmit: FormSubmissionPage,
  adminServices: AdminServicesPage,
  adminServiceAttendanceMigration: AdminServiceAttendanceMigrationPage,
  adminServiceAttendanceData: AdminServiceAttendanceDataPage,
  adminServiceAttendanceCommitment: AdminServiceAttendanceCommitmentPage,
  adminServiceAttendanceForecast: AdminServiceAttendanceForecastPage,
  adminNotifications: AdminNotificationsPage,
  adminNotificationsDashboard: AdminNotificationsDashboardPage,
  adminSundayReminders: AdminSundayRemindersPage,
  adminSettings: AdminSettingsPage,
  adminSettingsEmailTemplates: AdminSettingsEmailTemplatesPage,
  adminSettingsSystem: AdminSystemSettingsPage,
  adminSettingsConnectedApps: AdminConnectedAppsPage,
  adminSettingsAuditLogs: AdminAuditLogsPage,
  connectApp: ConnectAppPage,
  adminApprovals: AdminApprovalsPage,
  approvalReview: ApprovalReviewPage,
  adminRecruitment: AdminRecruitmentPage,
  adminRecruitmentImport: AdminRecruitmentImportPage,
  adminRecruitmentOverrides: AdminRecruitmentOverridesPage,
  adminRecruitmentEndorsementOverride: AdminRecruitmentEndorsementOverridePage,
  adminSettingsRecruitment: AdminRecruitmentSettingsPage,
  recruitment: RecruitmentProgressPage,
  recruitmentApply: RecruitmentApplyPage,
  recruitmentInterview: RecruitmentInterviewWizardPage,
  recruitmentEvaluation: RecruitmentEvaluationWizardPage,
};

function OfflineNavigationFallback({ onGoBack }: { onGoBack: () => void }) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center justify-center space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center dark:border-amber-800/60 dark:bg-amber-950/45">
      <WifiOff className="h-10 w-10 text-amber-700 dark:text-amber-400" aria-hidden="true" />
      <h1 className="text-2xl font-semibold text-amber-950 dark:text-amber-100">You are offline</h1>
      <p className="text-sm text-amber-800 dark:text-amber-200">
        Only the prepared Attendance Data view is available without a connection. Return to the
        previous page or reconnect to continue.
      </p>
      <Button onClick={onGoBack} variant="primaryOutline">
        Go Back
      </Button>
    </section>
  );
}

function OfflineNavigationGuard() {
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const lastSupportedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOfflineSupportedPath(location.pathname)) {
      lastSupportedPathRef.current = `${location.pathname}${location.search}${location.hash}`;
    }
  }, [location.hash, location.pathname, location.search]);

  if (isOnline || isOfflineSupportedPath(location.pathname)) {
    return <Outlet />;
  }

  function handleGoBack() {
    const lastSupportedPath = lastSupportedPathRef.current;
    if (lastSupportedPath) {
      navigate(lastSupportedPath, { replace: true });
      return;
    }

    navigate(-1);
  }

  return <OfflineNavigationFallback onGoBack={handleGoBack} />;
}

function RequireAdminAuth({
  children,
  requiredPermission,
}: {
  children: ReactElement;
  requiredPermission?: AdminPermissionKey | readonly AdminPermissionKey[];
}) {
  const { data, isLoading, can } = useAdminAuthQuery();
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const isOfflineAttendanceRoute = !isOnline && isOfflineSupportedPath(location.pathname);

  if (isOfflineAttendanceRoute) {
    return children;
  }

  if (isLoading) {
    // Avoid rendering full-page skeletons to prevent double layout shifts
    // during route chunk resolutions.
    return null;
  }

  const isAuthenticated = data?.isAuthenticated ?? false;
  const hasSession = Boolean(data?.session);

  if (!hasSession) {
    const redirectTarget = `${location.pathname}${location.search}${location.hash}`;
    const searchParams = new URLSearchParams({ redirect: redirectTarget });
    return <Navigate to={`${ROUTE_PATHS.login}?${searchParams.toString()}`} replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTE_PATHS.notFound} replace />;
  }

  if (requiredPermission ? !can(requiredPermission) : !can('canReadAdminData')) {
    return <Navigate to={ROUTE_PATHS.notFound} replace />;
  }

  return children;
}

function renderAppRoute({
  key,
  requiresAuth,
  requiredPermission,
}: AppRouteDefinition): ReactElement {
  const Component = routeComponents[key];
  const page = (
    <LazyRoute>
      <Component />
    </LazyRoute>
  );

  return requiresAuth || requiredPermission !== undefined ? (
    <RequireAdminAuth requiredPermission={requiredPermission}>{page}</RequireAdminAuth>
  ) : (
    page
  );
}

const legacyExcuseRedirectLoader = () => redirect(ROUTE_PATHS.excuseRequest);
const legacyExcuseRedirectElement = <Navigate to={ROUTE_PATHS.excuseRequest} replace />;

export const appRoutes = [
  {
    path: '/events/excuse-request-2026',
    loader: legacyExcuseRedirectLoader,
    element: legacyExcuseRedirectElement,
  },
  {
    path: '/events/excuse-request-2026/register',
    loader: legacyExcuseRedirectLoader,
    element: legacyExcuseRedirectElement,
  },
  {
    path: '/events/excuse-request-2026/register-public',
    loader: legacyExcuseRedirectLoader,
    element: legacyExcuseRedirectElement,
  },
  {
    path: '/events/excuse-request-2026/countdown',
    loader: legacyExcuseRedirectLoader,
    element: legacyExcuseRedirectElement,
  },
  {
    path: '/events/excuse-request-2026/*',
    loader: legacyExcuseRedirectLoader,
    element: legacyExcuseRedirectElement,
  },
  {
    element: <ResponsiveShellLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <OfflineNavigationGuard />,
        children: APP_ROUTE_DEFINITIONS.filter((route) => route.layout === 'shell').map(
          (route) => ({
            path: route.path,
            element: renderAppRoute(route),
          }),
        ),
      },
    ],
  },
  {
    element: <OfflineNavigationGuard />,
    errorElement: <RouteErrorBoundary />,
    children: APP_ROUTE_DEFINITIONS.filter((route) => route.layout === 'standalone').map(
      (route) => ({
        path: route.path,
        element: renderAppRoute(route),
      }),
    ),
  },
  {
    path: ROUTE_PATHS.notFound,
    element: (
      <LazyRoute>
        <NotFoundPage />
      </LazyRoute>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: '*',
    element: <Navigate to={ROUTE_PATHS.notFound} replace />,
  },
];

export const appRouter = createBrowserRouter(appRoutes);

export {
  RouteLoadingFallback,
  LazyRoute,
  ResponsiveShellLayout,
  isOfflineSupportedPath,
  OfflineNavigationFallback,
  OfflineNavigationGuard,
  RequireAdminAuth,
  renderAppRoute,
};
