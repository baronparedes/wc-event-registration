import { SlidersHorizontal, UserX } from 'lucide-react';

import {
  Avatar,
  Badge,
  Button,
  MobileCard,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardHeader,
} from '@/components/ui';
import {
  RECRUITMENT_STEPS,
  type RecruitmentApplicationStatus,
  type RecruitmentOverrideRowItem,
} from '@/lib/domain/recruitment';

import { formatApplicationStatusLabel } from '../constants';

interface RecruitmentOverridesMobileListProps {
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

export function RecruitmentOverridesMobileList({
  items,
  onOpenOverrideModal,
}: RecruitmentOverridesMobileListProps) {
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const { application } = item;
        const stepMeta = RECRUITMENT_STEPS.find(
          (step) => step.stepNumber === application.current_step,
        );

        return (
          <MobileCard key={application.id}>
            <MobileCardHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    name={application.full_name}
                    avatarObjectKey={application.avatar_object_key}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-bold text-text">
                      {application.full_name}
                    </h4>
                    <p className="truncate text-xs text-muted">{application.email}</p>
                  </div>
                </div>
                <Badge variant={getStatusBadgeVariant(application.status)}>
                  {formatApplicationStatusLabel(application.status)}
                </Badge>
              </div>
            </MobileCardHeader>

            <MobileCardBody>
              <MobileCardContent className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Current Step</span>
                  <span className="font-medium text-text">
                    Step {application.current_step}
                    {stepMeta ? `: ${stepMeta.shortLabel}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Role</span>
                  <span className="font-medium text-text">
                    {application.confirmed_role ?? application.desired_role}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {item.isLegacyImport && <Badge variant="secondary">Legacy</Badge>}
                  {item.missingCoachSteps.length > 0 ? (
                    <Badge variant="destructive" className="gap-1">
                      <UserX className="h-3 w-3" aria-hidden="true" />
                      {item.missingCoachSteps.length} Missing Coach
                    </Badge>
                  ) : (
                    <Badge variant="outline">All Assigned</Badge>
                  )}
                </div>
              </MobileCardContent>

              <MobileCardActions>
                <Button
                  type="button"
                  size="sm"
                  variant="primaryOutline"
                  className="w-full"
                  onClick={() => onOpenOverrideModal(item)}
                >
                  <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Override Details
                </Button>
              </MobileCardActions>
            </MobileCardBody>
          </MobileCard>
        );
      })}
    </div>
  );
}
