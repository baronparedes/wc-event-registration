import { SlidersHorizontal, UserX } from 'lucide-react';

import {
  Avatar,
  Badge,
  Button,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui';
import {
  RECRUITMENT_STEPS,
  type RecruitmentApplicationStatus,
  type RecruitmentOverrideRowItem,
} from '@/lib/domain/recruitment';

import { formatApplicationStatusLabel } from '../constants';

interface RecruitmentOverridesTableProps {
  items: RecruitmentOverrideRowItem[];
  onOpenOverrideModal: (item: RecruitmentOverrideRowItem) => void;
}

function getStatusBadgeVariant(
  status: RecruitmentApplicationStatus,
): 'default' | 'secondary' | 'accent' | 'destructive' {
  switch (status) {
    case 'active':
      return 'default';
    case 'deployed':
      return 'accent';
    case 'on_hold':
      return 'secondary';
    case 'archived':
    case 'declined':
    case 'withdrawn':
      return 'destructive';
  }
}

export function RecruitmentOverridesTable({
  items,
  onOpenOverrideModal,
}: RecruitmentOverridesTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
      <ListTable>
        <ListTableHead>
          <ListTableHeaderRow>
            <ListTableHeaderCell>Applicant</ListTableHeaderCell>
            <ListTableHeaderCell>Role</ListTableHeaderCell>
            <ListTableHeaderCell>Current Step</ListTableHeaderCell>
            <ListTableHeaderCell>Endorsement</ListTableHeaderCell>
            <ListTableHeaderCell>Status</ListTableHeaderCell>
            <ListTableHeaderCell>Assignments</ListTableHeaderCell>
            <ListTableHeaderCell className="text-right">Action</ListTableHeaderCell>
          </ListTableHeaderRow>
        </ListTableHead>

        <ListTableBody divider="default">
          {items.map((item) => {
            const { application } = item;
            const stepMeta = RECRUITMENT_STEPS.find(
              (step) => step.stepNumber === application.current_step,
            );

            return (
              <ListTableRow key={application.id}>
                <ListTableCell>
                  <div className="flex min-w-[220px] items-center gap-3">
                    <Avatar
                      name={application.full_name}
                      avatarObjectKey={application.avatar_object_key}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-semibold text-text">
                          {application.full_name}
                        </span>
                        {item.isLegacyImport && <Badge variant="secondary">Legacy</Badge>}
                      </div>
                      <p className="truncate text-xs text-muted">{application.email}</p>
                    </div>
                  </div>
                </ListTableCell>

                <ListTableCell>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-text">
                      {application.confirmed_role ?? application.desired_role}
                    </p>
                    <p className="text-xs text-muted">
                      {application.confirmed_role ? 'Confirmed' : 'Desired'}
                    </p>
                  </div>
                </ListTableCell>

                <ListTableCell>
                  <span className="text-sm text-text whitespace-nowrap">
                    Step {application.current_step}
                    {stepMeta ? `: ${stepMeta.shortLabel}` : ''}
                  </span>
                </ListTableCell>

                <ListTableCell>
                  {application.application_type === 'reactivation_orientation' && (
                    <Badge variant="outline">Not Required</Badge>
                  )}
                  {application.application_type !== 'reactivation_orientation' &&
                    application.dgroup_approval_status === 'approved' && (
                      <Badge variant="default">Endorsed</Badge>
                    )}
                  {application.application_type !== 'reactivation_orientation' &&
                    application.dgroup_approval_status === 'rejected' && (
                      <Badge variant="destructive">Not Endorsed</Badge>
                    )}
                  {application.application_type !== 'reactivation_orientation' &&
                    application.dgroup_approval_status !== 'approved' &&
                    application.dgroup_approval_status !== 'rejected' && (
                      <Badge variant="secondary">Pending</Badge>
                    )}
                </ListTableCell>

                <ListTableCell>
                  <Badge variant={getStatusBadgeVariant(application.status)}>
                    {formatApplicationStatusLabel(application.status)}
                  </Badge>
                </ListTableCell>

                <ListTableCell>
                  {item.missingCoachSteps.length > 0 ? (
                    <Badge variant="destructive" className="gap-1 whitespace-nowrap">
                      <UserX className="h-3 w-3" aria-hidden="true" />
                      {item.missingCoachSteps.length} Missing Coach
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="whitespace-nowrap">
                      All Assigned
                    </Badge>
                  )}
                </ListTableCell>

                <ListTableCell className="text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="primaryOutline"
                    onClick={() => onOpenOverrideModal(item)}
                  >
                    <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Override Details
                  </Button>
                </ListTableCell>
              </ListTableRow>
            );
          })}
        </ListTableBody>
      </ListTable>
    </div>
  );
}
