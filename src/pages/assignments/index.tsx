import { useMemo, useState } from 'react';

import { AlertCircle, ClipboardCheck } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';

import { AdminPageShell } from '@/components/layout';
import { ButtonGroup, EmptyState, FormSelectField, SearchInputField } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useMyRecruitmentAssignmentsQuery } from '@/hooks/domain/recruitment';
import { useIsMobileViewport } from '@/hooks/utils';
import {
  type MyRecruitmentAssignment,
  type MyRecruitmentAssignmentBucket,
  RECRUITMENT_STEPS,
} from '@/lib/domain/recruitment';

import { AssignmentDetailDialog, AssignmentsMobileList, AssignmentsTable } from './components';

type StatusFilter = MyRecruitmentAssignmentBucket | 'all';

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'all', label: 'All' },
];

const STEP_FILTER_OPTIONS = [
  { value: 'all', label: 'All Steps' },
  ...RECRUITMENT_STEPS.filter((step) => step.stepNumber >= 2 && step.stepNumber <= 6).map(
    (step) => ({
      value: String(step.stepNumber),
      label: `Step ${step.stepNumber}: ${step.shortLabel}`,
    }),
  ),
];

function getEmptyStateDescription(hasActiveFilters: boolean, status: StatusFilter): string {
  if (hasActiveFilters) {
    return 'No recruitment assignments match your current filters.';
  }
  if (status === 'upcoming') {
    return 'You have no upcoming recruitment assignments right now.';
  }
  if (status === 'completed') {
    return 'You have no completed recruitment assignments yet.';
  }
  return 'You have not been assigned to any recruitment sessions yet.';
}

export function MyAssignmentsPage() {
  const authQuery = useAdminAuthQuery();
  const location = useLocation();
  const isMobileViewport = useIsMobileViewport();

  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('upcoming');
  const [selectedStep, setSelectedStep] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAssignment, setSelectedAssignment] = useState<MyRecruitmentAssignment | null>(
    null,
  );

  const hasSession = Boolean(authQuery.data?.session);
  const {
    data: allAssignments = [],
    isLoading,
    isError,
    error,
  } = useMyRecruitmentAssignmentsQuery(hasSession);

  const filteredAssignments = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return allAssignments.filter((item) => {
      if (selectedStatus !== 'all' && item.assignment_bucket !== selectedStatus) {
        return false;
      }

      if (selectedStep !== 'all' && String(item.step_number) !== selectedStep) {
        return false;
      }

      if (normalizedSearch) {
        const role = (item.confirmed_role ?? item.desired_role).toLowerCase();
        const matchesName = item.applicant_full_name.toLowerCase().includes(normalizedSearch);
        const matchesNickname = item.applicant_nickname.toLowerCase().includes(normalizedSearch);
        const matchesEmail = item.applicant_email.toLowerCase().includes(normalizedSearch);
        const matchesRole = role.includes(normalizedSearch);
        if (!matchesName && !matchesNickname && !matchesEmail && !matchesRole) {
          return false;
        }
      }

      return true;
    });
  }, [allAssignments, selectedStatus, selectedStep, searchTerm]);

  if (authQuery.isLoading) {
    return (
      <AdminPageShell>
        <AdminPageShell.Content isLoading={true} loadingMessage="Loading your assignments...">
          {null}
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  if (!hasSession) {
    const redirectTarget = `${location.pathname}${location.search}${location.hash}`;
    const loginSearchParams = new URLSearchParams({ redirect: redirectTarget });
    return <Navigate to={`${ROUTE_PATHS.login}?${loginSearchParams.toString()}`} replace />;
  }

  const hasActiveFilters = selectedStep !== 'all' || searchTerm.trim().length > 0;

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[{ label: 'Hub', to: ROUTE_PATHS.home }, { label: 'My Assignments' }]}
        title="My Assignments"
        description="View recruitment interviews, orientations, observations, evaluations, and onboarding sessions assigned to you."
      />

      <AdminPageShell.Filters>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <ButtonGroup
            options={STATUS_OPTIONS}
            value={selectedStatus}
            onChange={setSelectedStatus}
            size="sm"
            fullWidth={isMobileViewport}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="w-full sm:w-52">
              <FormSelectField
                id="assignment-step-filter"
                label="Recruitment Step"
                placeholder=""
                value={selectedStep}
                onChange={setSelectedStep}
                options={STEP_FILTER_OPTIONS}
              />
            </div>

            <div className="w-full sm:w-64">
              <SearchInputField
                id="assignment-search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search applicant or role..."
                aria-label="Search assignments by applicant or role"
              />
            </div>
          </div>
        </div>
      </AdminPageShell.Filters>

      <AdminPageShell.Content
        isLoading={isLoading}
        loadingMessage="Loading your assigned sessions..."
      >
        {isError && (
          <div className="flex items-center gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-5 text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-medium">
              {error?.message || 'Failed to load your assignments.'}
            </p>
          </div>
        )}

        {!isError && filteredAssignments.length === 0 && (
          <div className="rounded-2xl border border-border bg-surface px-6 py-12 text-center">
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6 text-muted" />}
              title="No assignments found"
              description={getEmptyStateDescription(hasActiveFilters, selectedStatus)}
            />
          </div>
        )}

        {!isError && filteredAssignments.length > 0 && (
          <div>
            {isMobileViewport ? (
              <AssignmentsMobileList
                assignments={filteredAssignments}
                onInspect={setSelectedAssignment}
              />
            ) : (
              <AssignmentsTable
                assignments={filteredAssignments}
                onInspect={setSelectedAssignment}
              />
            )}
          </div>
        )}
      </AdminPageShell.Content>

      <AssignmentDetailDialog
        assignment={selectedAssignment}
        onClose={() => setSelectedAssignment(null)}
      />
    </AdminPageShell>
  );
}

export default MyAssignmentsPage;
