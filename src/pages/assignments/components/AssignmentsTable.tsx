import { Calendar, Eye, MessageSquare } from 'lucide-react';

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
import type { MyRecruitmentAssignment } from '@/lib/domain/recruitment';

import {
  formatAssignmentDateTime,
  formatPersonDisplayName,
  getAssignmentStatusBadge,
  getAssignmentStepMeta,
} from './utils';

interface AssignmentsTableProps {
  assignments: MyRecruitmentAssignment[];
  onInspect: (assignment: MyRecruitmentAssignment) => void;
}

export function AssignmentsTable({ assignments, onInspect }: AssignmentsTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-xs">
      <ListTable>
        <ListTableHead>
          <ListTableHeaderRow>
            <ListTableHeaderCell className="px-6">Applicant</ListTableHeaderCell>
            <ListTableHeaderCell>Step</ListTableHeaderCell>
            <ListTableHeaderCell>Role</ListTableHeaderCell>
            <ListTableHeaderCell>Schedule / Completed</ListTableHeaderCell>
            <ListTableHeaderCell>Status</ListTableHeaderCell>
            <ListTableHeaderCell className="px-6 text-right">Action</ListTableHeaderCell>
          </ListTableHeaderRow>
        </ListTableHead>
        <ListTableBody>
          {assignments.map((assignment) => {
            const stepMeta = getAssignmentStepMeta(assignment.step_number);
            const statusBadge = getAssignmentStatusBadge(assignment);
            const role = assignment.confirmed_role ?? assignment.desired_role;
            const displayName = formatPersonDisplayName(assignment.applicant_full_name);
            const displayNickname = formatPersonDisplayName(assignment.applicant_nickname);
            const dateLabel =
              assignment.assignment_bucket === 'completed'
                ? formatAssignmentDateTime(assignment.completed_at ?? assignment.scheduled_at)
                : formatAssignmentDateTime(assignment.scheduled_at);

            return (
              <ListTableRow
                key={assignment.transaction_id}
                onClick={() => onInspect(assignment)}
                className="cursor-pointer"
              >
                <ListTableCell className="px-6">
                  <div className="flex items-center gap-3">
                    <Avatar
                      avatarObjectKey={assignment.applicant_avatar_object_key}
                      name={displayName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-text">{displayName}</div>
                      <div className="truncate text-xs text-muted">
                        {displayNickname
                          ? `${displayNickname} • ${assignment.applicant_email}`
                          : assignment.applicant_email}
                      </div>
                    </div>
                  </div>
                </ListTableCell>

                <ListTableCell>
                  <div className="flex flex-col items-start gap-1">
                    <Badge variant="outline">
                      Step {assignment.step_number}: {stepMeta?.shortLabel ?? assignment.step_key}
                    </Badge>
                    {assignment.attempt_number > 1 && (
                      <span className="text-[11px] text-muted">
                        Attempt #{assignment.attempt_number}
                      </span>
                    )}
                  </div>
                </ListTableCell>

                <ListTableCell>
                  <Badge variant="secondary">{role}</Badge>
                </ListTableCell>

                <ListTableCell>
                  <div className="flex items-center gap-1.5 text-xs text-text">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                    <span>{dateLabel}</span>
                  </div>
                  {assignment.notes_count > 0 && (
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-muted">
                      <MessageSquare className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {assignment.notes_count} {assignment.notes_count === 1 ? 'note' : 'notes'}
                      </span>
                    </div>
                  )}
                </ListTableCell>

                <ListTableCell>
                  <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                </ListTableCell>

                <ListTableCell className="px-6 text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      onInspect(assignment);
                    }}
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    View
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
