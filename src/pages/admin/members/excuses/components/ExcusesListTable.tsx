import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  Avatar,
  Badge,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import type { MemberExcuseRecord } from '@/lib/domain/members';

import {
  formatExcuseDateRange,
  formatExcuseServices,
  getExcuseStatusBadgeVariant,
  getExcuseStatusLabel,
} from './helpers';

export interface ExcusesListTableProps {
  records: MemberExcuseRecord[];
  canManageApprovals: boolean;
}

export function ExcusesListTable({ records, canManageApprovals }: ExcusesListTableProps) {
  return (
    <ListTable>
      <ListTableHead>
        <ListTableHeaderRow>
          <ListTableHeaderCell>Member</ListTableHeaderCell>
          <ListTableHeaderCell>Type</ListTableHeaderCell>
          <ListTableHeaderCell>Schedule</ListTableHeaderCell>
          <ListTableHeaderCell>Status</ListTableHeaderCell>
          <ListTableHeaderCell>Reason</ListTableHeaderCell>
          <ListTableHeaderCell className="text-right">Links</ListTableHeaderCell>
        </ListTableHeaderRow>
      </ListTableHead>
      <ListTableBody>
        {records.map((record) => {
          const memberName = record.user?.full_name || record.member_id;
          const memberProfilePath = toRoute('adminMemberDetail', { id: record.user_id });

          return (
            <ListTableRow key={record.id}>
              <ListTableCell>
                <div className="flex items-center gap-3">
                  <Avatar
                    avatarObjectKey={record.user?.avatar_object_key}
                    name={memberName}
                    size="sm"
                    className="shrink-0 ring-1 ring-border"
                  />
                  <div className="min-w-0">
                    <Link
                      to={memberProfilePath}
                      className="font-medium text-text hover:text-primary transition-colors block truncate"
                    >
                      {memberName}
                    </Link>
                    <div className="text-xs text-muted truncate">
                      {record.user?.role || 'Member'}
                      {record.member_id ? ` · ${record.member_id}` : ''}
                    </div>
                  </div>
                </div>
              </ListTableCell>

              <ListTableCell>
                <div className="flex flex-col items-start gap-1">
                  <Badge variant={record.is_long_leave ? 'default' : 'outline'}>
                    {record.is_long_leave ? 'Long Leave' : 'Single-Sunday'}
                  </Badge>
                  {record.is_long_leave && (
                    <span className="text-xs text-muted">
                      {record.sundayCount} {record.sundayCount === 1 ? 'Sunday' : 'Sundays'}
                    </span>
                  )}
                </div>
              </ListTableCell>

              <ListTableCell>
                <div className="text-sm font-medium text-text">{formatExcuseDateRange(record)}</div>
                <div className="text-xs text-muted">{formatExcuseServices(record.services)}</div>
              </ListTableCell>

              <ListTableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={getExcuseStatusBadgeVariant(record.status)}>
                    {getExcuseStatusLabel(record.status)}
                  </Badge>
                  {record.isReturningSoon && <Badge variant="outline">Returning soon</Badge>}
                </div>
              </ListTableCell>

              <ListTableCell className="max-w-xs">
                <p className="text-sm text-muted line-clamp-2">
                  {record.reason?.trim() || 'No reason provided'}
                </p>
              </ListTableCell>

              <ListTableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
                  {record.isPendingLongLeave && canManageApprovals && (
                    <Link
                      to={ROUTE_PATHS.adminApprovals}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-surface-hover transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approvals
                    </Link>
                  )}
                  <Link
                    to={memberProfilePath}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text hover:bg-surface-hover transition-colors"
                  >
                    Profile
                    <ExternalLink className="h-3.5 w-3.5 text-muted" />
                  </Link>
                </div>
              </ListTableCell>
            </ListTableRow>
          );
        })}
      </ListTableBody>
    </ListTable>
  );
}
