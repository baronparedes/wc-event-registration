import { useMemo, useState } from 'react';

import { ArrowLeft, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import {
  AlertBanner,
  Badge,
  Button,
  ButtonGroup,
  EmptyState,
  FormSelectField,
  SearchInputField,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useAdminRecruitmentOverridesInfiniteQuery,
  useOverrideRecruitmentDetailsMutation,
} from '@/hooks/domain/recruitment';
import { useDebounceSearch, useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import {
  type OverrideRecruitmentDetailsInput,
  RECRUITMENT_STEPS,
  type RecruitmentApplicationStatus,
  type RecruitmentOverrideRowItem,
  type RecruitmentOverridesQuickFilter,
} from '@/lib/domain/recruitment';

import {
  RecruitmentOverrideDialog,
  RecruitmentOverridesMobileList,
  RecruitmentOverridesTable,
} from './components';

type StatusTabValue = RecruitmentApplicationStatus | 'all';

const STATUS_TABS: Array<{ value: StatusTabValue; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'deployed', label: 'Deployed' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'archived', label: 'Archived' },
  { value: 'declined', label: 'Declined' },
];

const STEP_FILTER_OPTIONS = [
  { label: 'All Steps', value: '' },
  ...RECRUITMENT_STEPS.map((step) => ({
    label: `Step ${step.stepNumber}: ${step.shortLabel}`,
    value: String(step.stepNumber),
  })),
];

export function AdminRecruitmentOverridesPage() {
  const navigate = useNavigate();
  const isMobile = useIsMobileViewport();

  const [statusTab, setStatusTab] = useState<StatusTabValue>('all');
  const [stepFilter, setStepFilter] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<RecruitmentOverridesQuickFilter>('all');
  const [editingItem, setEditingItem] = useState<RecruitmentOverrideRowItem | null>(null);

  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();

  const currentStep = stepFilter ? Number(stepFilter) : undefined;
  const statusParam = statusTab === 'all' ? undefined : statusTab;

  const { data, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useAdminRecruitmentOverridesInfiniteQuery({
      searchTerm: normalizedSearchTerm,
      status: statusParam,
      currentStep,
      quickFilter,
    });

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  const overrideMutation = useOverrideRecruitmentDetailsMutation();

  const items = useMemo(() => {
    return data?.pages.flatMap((page) => page.items) ?? [];
  }, [data]);

  const totalCount = data?.pages[0]?.totalCount ?? 0;

  const handleSaveOverrides = async (payload: OverrideRecruitmentDetailsInput) => {
    try {
      await overrideMutation.mutateAsync(payload);
      toast.success(
        `Saved silent override for ${editingItem?.application.full_name ?? 'applicant'}`,
      );
      setEditingItem(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save overrides');
    }
  };

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="Recruitment Details & Assignments Override"
        description="Manually tidy up legacy imports and override application status, steps, roles, dates, and coach assignments silently."
        badge={
          <Badge variant="outline" className="font-mono">
            {totalCount} {totalCount === 1 ? 'record' : 'records'}
          </Badge>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(ROUTE_PATHS.adminRecruitment)}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Back to Pipeline
          </Button>
        }
        breadcrumbs={[
          { label: 'Recruitment', to: ROUTE_PATHS.adminRecruitment },
          { label: 'Overrides' },
        ]}
      />

      <AdminBaseNavigation />

      <Tabs
        value={statusTab}
        onValueChange={(val) => setStatusTab(val as StatusTabValue)}
        className="print:hidden"
      >
        <TabsList containerClassName="justify-center" className="w-auto">
          {STATUS_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <AdminPageShell.Filters>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="w-full sm:max-w-sm">
              <SearchInputField
                id="recruitment-overrides-search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onClear={clearSearch}
                placeholder="Search applicant name, email, or phone..."
              />
            </div>

            <div className="w-full sm:w-56">
              <FormSelectField
                id="recruitment-overrides-step-filter"
                aria-label="Filter by current step"
                value={stepFilter}
                onChange={setStepFilter}
                options={STEP_FILTER_OPTIONS}
                placeholder=""
              />
            </div>
          </div>

          <ButtonGroup aria-label="Quick filter">
            <Button
              type="button"
              size="sm"
              variant={quickFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setQuickFilter('all')}
            >
              All Records
            </Button>
            <Button
              type="button"
              size="sm"
              variant={quickFilter === 'missing_coach' ? 'default' : 'outline'}
              onClick={() => setQuickFilter('missing_coach')}
            >
              Missing Coach
            </Button>
            <Button
              type="button"
              size="sm"
              variant={quickFilter === 'legacy' ? 'default' : 'outline'}
              onClick={() => setQuickFilter('legacy')}
            >
              Legacy Imported
            </Button>
          </ButtonGroup>
        </div>
      </AdminPageShell.Filters>

      <AdminPageShell.Content className="space-y-4">
        <AlertBanner
          variant="info"
          icon={<ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />}
          title="Silent & Strictly Audited Mode"
          description="Overrides saved here do not send emails or push notifications to applicants or coaches. Every change requires an audit reason and is recorded in Admin Audit Logs."
        />

        {isLoading && (
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        )}

        {!isLoading && isError && (
          <AlertBanner
            variant="error"
            title="Failed to load recruitment records"
            description={error?.message || 'An unexpected error occurred.'}
          />
        )}

        {!isLoading && !isError && items.length === 0 && (
          <EmptyState
            icon={<SlidersHorizontal className="h-10 w-10 text-muted" aria-hidden="true" />}
            title="No matching recruitment records"
            description="Try adjusting your search query, status tab, step filter, or quick filter."
          />
        )}

        {!isLoading && !isError && items.length > 0 && (
          <>
            {isMobile ? (
              <RecruitmentOverridesMobileList items={items} onOpenOverrideModal={setEditingItem} />
            ) : (
              <RecruitmentOverridesTable items={items} onOpenOverrideModal={setEditingItem} />
            )}

            <div ref={sentinelRef} className="h-6" />
            {isFetchingNextPage && (
              <div className="flex justify-center py-4">
                <Spinner size="sm" />
              </div>
            )}
          </>
        )}
      </AdminPageShell.Content>

      <RecruitmentOverrideDialog
        open={Boolean(editingItem)}
        item={editingItem}
        isSubmitting={overrideMutation.isPending}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveOverrides}
      />
    </AdminPageShell>
  );
}
