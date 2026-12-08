import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  Avatar,
  Badge,
  MobileCard,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardContentItem,
  MobileCardHeader,
} from '@/components/ui';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import type { MemberExcuseRecord } from '@/lib/domain/members';

import {
  formatExcuseDateRange,
  formatExcuseServices,
  getExcuseStatusBadgeVariant,
  getExcuseStatusLabel,
} from './helpers';

export interface ExcusesMobileListProps {
  records: MemberExcuseRecord[];
  canManageApprovals: boolean;
}

export function ExcusesMobileList({ records, canManageApprovals }: ExcusesMobileListProps) {
  return (
    <div className="space-y-3 pb-3">
      {records.map((record) => {
        const memberName = record.user?.full_name || record.member_id;
        const memberProfilePath = toRoute('adminMemberDetail', { id: record.user_id });

        return (
          <MobileCard key={record.id}>
            <MobileCardBody>
              <MobileCardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      avatarObjectKey={record.user?.avatar_object_key}
                      name={memberName}
                      size="sm"
                      className="shrink-0 ring-1 ring-border"
                    />
                    <div className="min-w-0">
                      <h3 className="font-heading font-semibold text-text truncate">
                        {memberName}
                      </h3>
                      <p className="text-xs text-muted truncate">
                        {record.user?.role || 'Member'}
                        {record.member_id ? ` · ${record.member_id}` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge variant={getExcuseStatusBadgeVariant(record.status)}>
                    {getExcuseStatusLabel(record.status)}
                  </Badge>
                </div>
              </MobileCardHeader>

              <MobileCardContent>
                <MobileCardContentItem label="Type">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={record.is_long_leave ? 'default' : 'outline'}>
                      {record.is_long_leave ? 'Long Leave' : 'Single-Sunday'}
                    </Badge>
                    {record.is_long_leave && (
                      <span className="text-xs text-muted">
                        {record.sundayCount} {record.sundayCount === 1 ? 'Sunday' : 'Sundays'}
                      </span>
                    )}
                    {record.isReturningSoon && <Badge variant="outline">Returning soon</Badge>}
                  </div>
                </MobileCardContentItem>

                <MobileCardContentItem label="Schedule">
                  <span className="text-text font-medium">{formatExcuseDateRange(record)}</span>
                </MobileCardContentItem>

                <MobileCardContentItem label="Services">
                  <span className="text-muted">{formatExcuseServices(record.services)}</span>
                </MobileCardContentItem>

                <MobileCardContentItem label="Reason">
                  <span className="text-muted line-clamp-2">
                    {record.reason?.trim() || 'No reason provided'}
                  </span>
                </MobileCardContentItem>
              </MobileCardContent>

              <MobileCardActions>
                <div className="flex w-full flex-col gap-2 sm:flex-row">
                  {record.isPendingLongLeave && canManageApprovals && (
                    <Link
                      to={ROUTE_PATHS.adminApprovals}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-medium text-white hover:bg-primary/90 transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Review in Approvals
                    </Link>
                  )}
                  <Link
                    to={memberProfilePath}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text hover:bg-surface-hover transition-colors"
                  >
                    View Member Profile
                    <ExternalLink className="h-3.5 w-3.5 text-muted" />
                  </Link>
                </div>
              </MobileCardActions>
            </MobileCardBody>
          </MobileCard>
        );
      })}
    </div>
  );
}
