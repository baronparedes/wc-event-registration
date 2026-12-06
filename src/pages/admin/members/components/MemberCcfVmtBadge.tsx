import { IdCard } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

import { Badge } from '@/components/ui/Badge';
import { getMemberCcfVmtInfo } from '@/lib/domain/members';

export type MemberCcfVmtBadgeProps = {
  metadata: Record<string, unknown> | null | undefined;
  className?: string;
};

export function MemberCcfVmtBadge({ metadata, className }: MemberCcfVmtBadgeProps) {
  const { isRegistered, ccfVmtId, ccfVmtDate } = getMemberCcfVmtInfo(metadata);

  if (!isRegistered || !ccfVmtId) {
    return null;
  }

  const tooltip = ccfVmtDate
    ? `CCF VMT ID: ${ccfVmtId} · Date: ${ccfVmtDate}`
    : `CCF VMT ID: ${ccfVmtId}`;

  return (
    <Badge
      variant="outline"
      icon={<IdCard className="h-3 w-3 text-primary" aria-hidden="true" />}
      title={tooltip}
      className={twMerge(
        'gap-1 border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] leading-none text-muted',
        className,
      )}
    >
      CCF VMT
    </Badge>
  );
}
