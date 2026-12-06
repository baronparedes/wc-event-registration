import { Badge, MobileCardHeader } from '@/components/ui';
import { Avatar } from '@/components/ui/Avatar';
import type { AdminMember } from '@/lib/domain/members';
import { formatDateTime } from '@/lib/infrastructure';

import { MemberCcfVmtBadge } from './MemberCcfVmtBadge';

export type MobileMemberHeaderProps = {
  member: AdminMember;
  className?: string;
};

export function MobileMemberHeader({ member, className }: MobileMemberHeaderProps) {
  const trimmedName = `${member.nickname ?? ''} ${member.last_name ?? ''}`.trim();
  const avatarName = trimmedName !== '' ? trimmedName : member.full_name;

  return (
    <MobileCardHeader className={className}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar
          name={avatarName}
          avatarObjectKey={member.avatar_object_key}
          size="md"
          className="shrink-0"
        />
        <div className="min-w-0">
          <h2 className="truncate text-[17px] font-semibold leading-snug text-[#0f172a]">
            {member.full_name}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 empty:hidden">
            {member.nickname && <p className="truncate text-sm text-muted">({member.nickname})</p>}
            <MemberCcfVmtBadge metadata={member.extra_metadata} />
          </div>
          <div className="flex flex-wrap gap-2 pt-1 pb-2 text-xs text-muted">
            <p>
              {member.role} • {member.category}
            </p>
            {member.last_activity && (
              <span className="text-xs text-muted">
                Last Active: {formatDateTime(member.last_activity)}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Badge
          variant={member.is_active ? 'default' : 'destructive'}
          className={`px-3 py-1 rounded-full ${member.is_active ? 'bg-primary text-white' : ''}`}
        >
          {member.is_active ? 'Active' : 'Inactive'}
        </Badge>
      </div>
    </MobileCardHeader>
  );
}
