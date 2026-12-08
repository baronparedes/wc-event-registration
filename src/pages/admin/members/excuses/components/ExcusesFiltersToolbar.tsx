import { AdminPageShell } from '@/components/layout';
import { ButtonGroup, FormSelectField, SearchInputField } from '@/components/ui';
import type { MemberExcuseStatusFilter, MemberExcuseTypeFilter } from '@/lib/domain/members';

export interface ExcusesFiltersToolbarProps {
  typeFilter: MemberExcuseTypeFilter;
  onTypeChange: (type: MemberExcuseTypeFilter) => void;
  statusFilter: MemberExcuseStatusFilter;
  onStatusChange: (status: MemberExcuseStatusFilter) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSearchClear: () => void;
}

export function ExcusesFiltersToolbar({
  typeFilter,
  onTypeChange,
  statusFilter,
  onStatusChange,
  searchQuery,
  onSearchChange,
  onSearchClear,
}: ExcusesFiltersToolbarProps) {
  return (
    <AdminPageShell.Filters>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ButtonGroup
          size="sm"
          value={typeFilter}
          onChange={(val) => onTypeChange(val as MemberExcuseTypeFilter)}
          options={[
            { value: 'all', label: 'All' },
            { value: 'long_leave', label: 'Long Leaves' },
            { value: 'single_sunday', label: 'Single-Sunday' },
          ]}
        />

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="w-full sm:w-48">
            <FormSelectField
              ariaLabel="Excuse Status"
              placeholder=""
              value={statusFilter}
              onChange={(value) => onStatusChange(value as MemberExcuseStatusFilter)}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'active_upcoming', label: 'Active & Upcoming' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Declined' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
          </div>

          <div className="w-full sm:w-64">
            <SearchInputField
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onClear={onSearchClear}
              placeholder="Search member, role, or reason..."
            />
          </div>
        </div>
      </div>
    </AdminPageShell.Filters>
  );
}
