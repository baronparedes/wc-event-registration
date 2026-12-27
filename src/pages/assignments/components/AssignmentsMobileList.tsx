import { Calendar, Eye, MessageSquare } from 'lucide-react';

import {
  Avatar,
  Badge,
  Button,
  MobileCard,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardContentItem,
  MobileCardDivider,
  MobileCardHeader,
} from '@/components/ui';
import type { MyRecruitmentAssignment } from '@/lib/domain/recruitment';

import {
  formatAssignmentDateTime,
  formatPersonDisplayName,
  getAssignmentStatusBadge,
  getAssignmentStepMeta,
} from './utils';

interface AssignmentsMobileListProps {
  assignments: MyRecruitmentAssignment[];
  onInspect: (assignment: MyRecruitmentAssignment) => void;
}

export function AssignmentsMobileList({ assignments, onInspect }: AssignmentsMobileListProps) {
  return (
    <div className="space-y-3 pb-3">
      {assignments.map((assignment) => {
        const stepMeta = getAssignmentStepMeta(assignment.step_number);
        const statusBadge = getAssignmentStatusBadge(assignment);
        const role = assignment.confirmed_role ?? assignment.desired_role;
        const displayName = formatPersonDisplayName(assignment.applicant_full_name);
        const displayNickname = formatPersonDisplayName(assignment.applicant_nickname);
        const isCompleted = assignment.assignment_bucket === 'completed';
        const dateLabel = isCompleted
          ? formatAssignmentDateTime(assignment.completed_at ?? assignment.scheduled_at)
          : formatAssignmentDateTime(assignment.scheduled_at);

        return (
          <MobileCard key={assignment.transaction_id}>
            <MobileCardBody>
              <MobileCardHeader>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar
                    avatarObjectKey={assignment.applicant_avatar_object_key}
                    name={displayName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-heading text-sm font-semibold text-text">
                      {displayName}
                    </h3>
                    <p className="truncate text-xs text-muted">
                      {displayNickname || assignment.applicant_email}
                    </p>
                  </div>
                </div>
                <Badge variant={statusBadge.variant} className="shrink-0">
                  {statusBadge.label}
                </Badge>
              </MobileCardHeader>

              <MobileCardDivider />

              <MobileCardContent>
                <MobileCardContentItem label="Step">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">
                      Step {assignment.step_number}: {stepMeta?.shortLabel ?? assignment.step_key}
                    </Badge>
                    {assignment.attempt_number > 1 && (
                      <span className="text-xs text-muted">
                        Attempt #{assignment.attempt_number}
                      </span>
                    )}
                  </div>
                </MobileCardContentItem>

                <MobileCardContentItem label="Role">
                  <Badge variant="secondary">{role}</Badge>
                </MobileCardContentItem>

                <MobileCardContentItem label={isCompleted ? 'Completed' : 'Scheduled'} colSpan={2}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-1.5 text-text">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                      <span>{dateLabel}</span>
                    </span>
                    {assignment.notes_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        {assignment.notes_count} {assignment.notes_count === 1 ? 'note' : 'notes'}
                      </span>
                    )}
                  </div>
                </MobileCardContentItem>
              </MobileCardContent>
            </MobileCardBody>

            <MobileCardActions className="px-4 pb-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-center"
                onClick={() => onInspect(assignment)}
              >
                <Eye className="mr-1.5 h-3.5 w-3.5" />
                View Details &amp; Notes
              </Button>
            </MobileCardActions>
          </MobileCard>
        );
      })}
    </div>
  );
}
