import { useMemo, useState } from 'react';

import {
  CalendarPlus,
  CheckCheck,
  ChevronDown,
  Download,
  Settings,
  SlidersHorizontal,
  Upload,
  Users,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import {
  Badge,
  Button,
  ButtonGroup,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  FormSelectField,
  SearchInputField,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useAdminRecruitmentApplicationsInfiniteQuery,
  useRecruitmentAgentQueueQuery,
} from '@/hooks/domain/recruitment';
import { useDebounceSearch, useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import {
  RECRUITMENT_ROLES,
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentApplicationStatus,
} from '@/lib/domain/recruitment';

import {
  BatchCompleteStepDialog,
  RecruitmentAgentQueuePanel,
  RecruitmentApplicantDetailDialog,
  RecruitmentMobileList,
  RecruitmentTable,
  ScheduleOrientationDialog,
  exportRecruitmentCsv,
} from './components';

type RecruitmentPageTab = 'pipeline' | 'agent';
type StatusFilterOption = RecruitmentApplicationStatus | 'all';

const STATUS_OPTIONS: Array<{ value: StatusFilterOption; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'deployed', label: 'Deployed' },
  { value: 'declined', label: 'Declined' },
  { value: 'all', label: 'All' },
];

const STEP_OPTIONS = [
  { label: 'All Steps', value: '' },
  ...RECRUITMENT_STEPS.map((s) => ({
    label: `Step ${s.stepNumber}: ${s.shortLabel}`,
    value: String(s.stepNumber),
  })),
];

const ROLE_OPTIONS = [
  { label: 'All Roles', value: '' },
  ...RECRUITMENT_ROLES.map((role) => ({
    label: role,
    value: role,
  })),
];

export function AdminRecruitmentPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useAdminAuthQuery();
  const canManageRecruitment = can('canManageRecruitment');
  const canOverrideRecruitmentDetails = can('canOverrideRecruitmentDetails');
  const isMobile = useIsMobileViewport();

  const deepLinkApplicationId = searchParams.get('applicationId')?.trim() || undefined;
  const activeTab: RecruitmentPageTab = searchParams.get('tab') === 'agent' ? 'agent' : 'pipeline';

  const handleTabChange = (nextTab: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'agent') {
      nextParams.set('tab', 'agent');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const agentPendingQuery = useRecruitmentAgentQueueQuery({ status: 'pending' });
  const pendingAgentCount = agentPendingQuery.data?.pendingCount ?? 0;

  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('active');
  const [stepFilter, setStepFilter] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [selectedApplication, setSelectedApplication] = useState<RecruitmentApplication | null>(
    null,
  );
  const [isScheduleOrientationOpen, setIsScheduleOrientationOpen] = useState(false);
  const [isBatchCompleteOpen, setIsBatchCompleteOpen] = useState(false);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();

  const currentStep = stepFilter ? Number(stepFilter) : undefined;
  const statusParam = statusFilter === 'all' ? undefined : statusFilter;
  const roleParam = roleFilter || undefined;

  const { data, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useAdminRecruitmentApplicationsInfiniteQuery({
      searchTerm: normalizedSearchTerm,
      status: statusParam,
      currentStep,
      role: roleParam,
    });

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  const applications = useMemo(() => {
    return data?.pages.flatMap((page) => page.items) ?? [];
  }, [data]);

  const deepLinkedFromList = deepLinkApplicationId
    ? (applications.find((app) => app.id === deepLinkApplicationId) ?? null)
    : null;

  const deepLinkDetailQuery = useAdminRecruitmentApplicationDetailQuery(
    deepLinkApplicationId,
    Boolean(deepLinkApplicationId && !selectedApplication && !deepLinkedFromList),
  );

  const deepLinkedFromDetail = deepLinkApplicationId
    ? (deepLinkDetailQuery.data?.application ?? null)
    : null;

  const activeApplication = selectedApplication ?? deepLinkedFromList ?? deepLinkedFromDetail;

  const handleCloseDetailDialog = () => {
    setSelectedApplication(null);
    if (deepLinkApplicationId) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('applicationId');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleOpenApplicantById = (applicationId: string) => {
    const matched = applications.find((app) => app.id === applicationId);
    if (matched) {
      setSelectedApplication(matched);
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('applicationId', applicationId);
    setSearchParams(nextParams, { replace: true });
  };

  const totalCount = data?.pages[0]?.totalCount ?? 0;

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="Volunteer Recruitment Pipeline"
        description="Oversee the 9-step volunteer lifecycle, applicant sessions, pastoral coaching rubrics, and deployments."
        badge={
          <Badge variant="outline" className="font-mono">
            {totalCount} {totalCount === 1 ? 'applicant' : 'applicants'}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManageRecruitment && (
              <Button
                variant="default"
                onClick={() => setIsScheduleOrientationOpen(true)}
                className="w-full sm:w-auto"
              >
                <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
                Schedule Orientation
              </Button>
            )}
            {canManageRecruitment && (
              <Button
                variant="primaryOutline"
                onClick={() => setIsBatchCompleteOpen(true)}
                className="w-full sm:w-auto"
              >
                <CheckCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                Batch Complete
              </Button>
            )}
            <DropdownMenu
              open={isActionsMenuOpen}
              onOpenChange={setIsActionsMenuOpen}
              className="w-full sm:w-auto"
              menuClassName="w-52"
              trigger={
                <Button
                  type="button"
                  variant="primaryOutline"
                  onClick={() => setIsActionsMenuOpen((prev) => !prev)}
                  className="relative w-full sm:w-auto"
                >
                  <span>Actions</span>
                  <ChevronDown
                    className="absolute right-4 h-4 w-4 shrink-0 sm:static"
                    aria-hidden="true"
                  />
                </Button>
              }
            >
              <DropdownMenuItem
                onClick={() => {
                  if (isExportingCsv) return;
                  setIsActionsMenuOpen(false);
                  setIsExportingCsv(true);
                  void exportRecruitmentCsv({
                    searchTerm: normalizedSearchTerm,
                    status: statusParam,
                    currentStep,
                    role: roleParam,
                  }).finally(() => setIsExportingCsv(false));
                }}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  {isExportingCsv ? (
                    <Spinner size="sm" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  )}
                  <span>{isExportingCsv ? 'Exporting CSV...' : 'Export CSV'}</span>
                </span>
              </DropdownMenuItem>
              {canManageRecruitment && (
                <DropdownMenuItem
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    navigate(ROUTE_PATHS.adminRecruitmentImport);
                  }}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Upload className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span>Import Legacy CSV</span>
                  </span>
                </DropdownMenuItem>
              )}
              {canOverrideRecruitmentDetails && (
                <DropdownMenuItem
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    navigate(ROUTE_PATHS.adminRecruitmentOverrides);
                  }}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span>Override Details</span>
                  </span>
                </DropdownMenuItem>
              )}
              {canManageRecruitment && (
                <DropdownMenuItem
                  onClick={() => {
                    setIsActionsMenuOpen(false);
                    navigate(ROUTE_PATHS.adminSettingsRecruitment);
                  }}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Settings className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span>Recruitment Settings</span>
                  </span>
                </DropdownMenuItem>
              )}
            </DropdownMenu>
          </div>
        }
        breadcrumbs={[{ label: 'Recruitment' }]}
      />

      <AdminBaseNavigation />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="print:hidden">
        <TabsList containerClassName="justify-center" className="w-auto">
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          <TabsTrigger value="agent" className="inline-flex items-center gap-2">
            <span>Hub AI Agent</span>
            {pendingAgentCount > 0 && (
              <Badge variant="default" className="px-1.5 py-0 text-[11px]">
                {pendingAgentCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {activeTab === 'agent' ? (
        <AdminPageShell.Content>
          <RecruitmentAgentQueuePanel onOpenApplicant={handleOpenApplicantById} />
        </AdminPageShell.Content>
      ) : (
        <>
          <AdminPageShell.Filters>
            <div className="space-y-3">
              <div className="flex justify-start">
                <ButtonGroup
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as StatusFilterOption)}
                  options={STATUS_OPTIONS}
                  ariaLabel="Filter applicants by status"
                  size="sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <SearchInputField
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  onClear={clearSearch}
                  placeholder="Search by name, nickname, email, phone..."
                />

                <FormSelectField
                  placeholder=""
                  ariaLabel="Filter by Step"
                  value={stepFilter}
                  onChange={(val) => setStepFilter(val)}
                  options={STEP_OPTIONS}
                />

                <FormSelectField
                  placeholder=""
                  ariaLabel="Filter by Role"
                  value={roleFilter}
                  onChange={(val) => setRoleFilter(val)}
                  options={ROLE_OPTIONS}
                />
              </div>
            </div>
          </AdminPageShell.Filters>

          <AdminPageShell.Content>
            {(() => {
              if (isLoading) {
                return (
                  <div className="flex min-h-[350px] items-center justify-center rounded-2xl border border-border bg-surface">
                    <Spinner size="lg" />
                  </div>
                );
              }
              if (isError) {
                return (
                  <div className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-center text-sm text-danger">
                    {error instanceof Error
                      ? error.message
                      : 'Failed to load recruitment applications.'}
                  </div>
                );
              }
              if (applications.length === 0) {
                return (
                  <div className="rounded-2xl border border-border bg-surface px-6 py-12">
                    <EmptyState
                      icon={<Users className="h-8 w-8 text-muted" />}
                      title="No applicants found"
                      description={
                        searchTerm || stepFilter || roleFilter || statusFilter !== 'all'
                          ? 'No recruitment applications match the current filter criteria.'
                          : 'No volunteer recruitment applications have been received yet.'
                      }
                    />
                  </div>
                );
              }
              return (
                <div className="space-y-4">
                  {isMobile ? (
                    <RecruitmentMobileList
                      applications={applications}
                      onSelectApplication={(app) => setSelectedApplication(app)}
                    />
                  ) : (
                    <RecruitmentTable
                      applications={applications}
                      onSelectApplication={(app) => setSelectedApplication(app)}
                    />
                  )}

                  {/* Infinite scroll sentinel */}
                  <div ref={sentinelRef} className="py-2 text-center">
                    {isFetchingNextPage && <Spinner size="sm" />}
                  </div>
                </div>
              );
            })()}
          </AdminPageShell.Content>
        </>
      )}

      <RecruitmentApplicantDetailDialog
        application={activeApplication}
        isOpen={!!activeApplication}
        onClose={handleCloseDetailDialog}
      />

      <ScheduleOrientationDialog
        isOpen={isScheduleOrientationOpen}
        onClose={() => setIsScheduleOrientationOpen(false)}
      />

      <BatchCompleteStepDialog
        isOpen={isBatchCompleteOpen}
        onClose={() => setIsBatchCompleteOpen(false)}
      />
    </AdminPageShell>
  );
}
