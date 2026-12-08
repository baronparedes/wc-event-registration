import {
  type AdminMemberExcuseStatus,
  type MemberExcuseKpiFilter,
  type MemberExcuseRecord,
  formatIsoDateShort,
} from '@/lib/domain/members';

export type ExcuseBadgeVariant = 'default' | 'secondary' | 'accent' | 'destructive' | 'outline';

export function getExcuseStatusBadgeVariant(status: AdminMemberExcuseStatus): ExcuseBadgeVariant {
  switch (status) {
    case 'approved':
      return 'secondary';
    case 'pending':
      return 'accent';
    case 'rejected':
      return 'destructive';
    case 'cancelled':
    default:
      return 'outline';
  }
}

export function getExcuseStatusLabel(status: AdminMemberExcuseStatus): string {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'pending':
      return 'Pending';
    case 'rejected':
      return 'Declined';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function formatExcuseDateRange(record: MemberExcuseRecord): string {
  if (record.is_long_leave && record.effectiveStartDate !== record.effectiveEndDate) {
    return `${formatIsoDateShort(record.effectiveStartDate)} – ${formatIsoDateShort(record.effectiveEndDate)}`;
  }
  return formatIsoDateShort(record.effectiveStartDate);
}

export function formatExcuseServices(services: string[]): string {
  if (services.length === 0) {
    return 'All Services';
  }
  return services.join(', ');
}

export function getKpiFilterLabel(kpiFilter: MemberExcuseKpiFilter): string {
  switch (kpiFilter) {
    case 'on_long_leave':
      return 'Currently on Long Leave';
    case 'upcoming_sunday':
      return 'Upcoming Sunday Excuses';
    case 'pending_long_leave':
      return 'Pending Long Leaves';
    case 'returning_soon':
      return 'Returning Soon (Next 14 Days)';
    case 'all':
    default:
      return 'All Records';
  }
}
