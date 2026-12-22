import { Edit2, LockKeyhole, Trash2 } from 'lucide-react';

import {
  Badge,
  MobileCard,
  MobileCardActionButton,
  MobileCardActionPill,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardContentItem,
  MobileCardDivider,
  MobileCardHeader,
} from '@/components/ui';
import type { RbacRoleItem } from '@/hooks/domain/auth';

type MobileRbacRoleCardProps = {
  role: RbacRoleItem;
  onEdit: (role: RbacRoleItem) => void;
  onDelete: (role: RbacRoleItem) => void;
};

export function MobileRbacRoleCard({ role, onEdit, onDelete }: MobileRbacRoleCardProps) {
  const isSuperAdmin = role.key === 'super_admin';
  const canDelete = !role.is_system && role.assigned_user_count === 0;

  return (
    <MobileCard>
      <MobileCardBody>
        <MobileCardHeader>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-base font-semibold leading-snug text-text">
                {role.label}
              </h2>
              <Badge variant={role.is_system ? 'secondary' : 'outline'}>
                {role.is_system ? 'System' : 'Custom'}
              </Badge>
            </div>
            <p className="font-mono text-xs text-muted">{role.key}</p>
            {role.description && <p className="text-xs text-muted">{role.description}</p>}
          </div>
        </MobileCardHeader>

        <MobileCardDivider />

        <MobileCardContent className="text-center">
          <MobileCardContentItem label="Permissions" value={`${role.permissions.length} granted`} />
          <MobileCardContentItem label="Assigned Users" value={String(role.assigned_user_count)} />
        </MobileCardContent>
      </MobileCardBody>

      <MobileCardActions>
        {isSuperAdmin ? (
          <MobileCardActionPill>
            <LockKeyhole className="h-4 w-4" aria-hidden="true" />
            Protected Role
          </MobileCardActionPill>
        ) : (
          <>
            <MobileCardActionButton onClick={() => onEdit(role)}>
              <Edit2 className="h-4 w-4" />
              Edit
            </MobileCardActionButton>
            {!role.is_system && (
              <MobileCardActionButton
                variant="accent"
                disabled={!canDelete}
                onClick={() => onDelete(role)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </MobileCardActionButton>
            )}
          </>
        )}
      </MobileCardActions>
    </MobileCard>
  );
}
