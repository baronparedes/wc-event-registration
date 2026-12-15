import { useState } from 'react';

import { Unlink } from 'lucide-react';

import { AlertBanner, Badge, Button, FormSelectField, SectionCard } from '@/components/ui';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useManageConnectedAppMutation,
  useMemberAppAccessQuery,
  useUpsertMemberAppAccessMutation,
} from '@/hooks/domain/connected-apps';
import type { MemberAppAccessItem } from '@/lib/domain/connected-apps';
import { formatDateTime } from '@/lib/infrastructure';

interface MemberConnectedAppsSectionProps {
  memberId: string;
  authUserId?: string | null;
  disabled?: boolean;
}

export function MemberConnectedAppsSection({
  memberId,
  authUserId,
  disabled = false,
}: MemberConnectedAppsSectionProps) {
  const { data: authState, can } = useAdminAuthQuery();
  const canManage = can('canManageAppAccess');

  const accessQuery = useMemberAppAccessQuery(memberId, canManage);
  const upsertMutation = useUpsertMemberAppAccessMutation();
  const manageMutation = useManageConnectedAppMutation();

  const [unlinkedSuccess, setUnlinkedSuccess] = useState(false);

  if (!canManage) {
    return null;
  }

  const items = accessQuery.data ?? [];
  const actorAuthId = authState?.session?.user?.id ?? null;

  const handleToggle = async (item: MemberAppAccessItem) => {
    const nextEnabled = !item.enabled;
    const defaultRoles =
      nextEnabled && item.roles.length === 0 && item.allowed_roles.length > 0
        ? [item.allowed_roles[0]]
        : item.roles;

    await upsertMutation.mutateAsync({
      userId: memberId,
      appSlug: item.app_slug,
      enabled: nextEnabled,
      roles: nextEnabled ? defaultRoles : [],
      expiresAt: nextEnabled ? item.expires_at : null,
      updatedBy: actorAuthId,
    });
  };

  const handleRoleChange = async (item: MemberAppAccessItem, nextRole: string) => {
    await upsertMutation.mutateAsync({
      userId: memberId,
      appSlug: item.app_slug,
      enabled: item.enabled,
      roles: nextRole ? [nextRole] : [],
      expiresAt: item.expires_at,
      updatedBy: actorAuthId,
    });
  };

  const handleExpiryChange = async (item: MemberAppAccessItem, dateValue: string) => {
    const expiresAt = dateValue ? new Date(`${dateValue}T23:59:59Z`).toISOString() : null;
    await upsertMutation.mutateAsync({
      userId: memberId,
      appSlug: item.app_slug,
      enabled: item.enabled,
      roles: item.roles,
      expiresAt,
      updatedBy: actorAuthId,
    });
  };

  const handleUnlinkAuth = async () => {
    setUnlinkedSuccess(false);
    await manageMutation.mutateAsync({
      action: 'unlink_member_auth',
      user_id: memberId,
    });
    setUnlinkedSuccess(true);
  };

  return (
    <SectionCard
      title="Connected Apps"
      subtitle="Control which external portfolio apps this volunteer can sign in to via Welcome Hub."
      headerAction={
        authUserId && !unlinkedSuccess ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || manageMutation.isPending}
            onClick={handleUnlinkAuth}
          >
            <Unlink className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            {manageMutation.isPending ? 'Unlinking…' : 'Unlink Google Account'}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {(upsertMutation.isError || manageMutation.isError) && (
          <AlertBanner
            variant="error"
            title="Unable to update connected app access"
            description={
              upsertMutation.error?.message ?? manageMutation.error?.message ?? 'Unknown error'
            }
          />
        )}

        {unlinkedSuccess && (
          <AlertBanner
            variant="success"
            title="Google account unlinked"
            description="This member can now re-link their profile on their next sign-in."
          />
        )}

        {accessQuery.isLoading ? (
          <p className="text-sm text-muted py-2">Loading connected apps…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted py-2">No connected apps are registered yet.</p>
        ) : (
          items.map((item) => {
            const expiryInputValue = item.expires_at ? item.expires_at.slice(0, 10) : '';
            const roleOptions = item.allowed_roles.map((r) => ({ value: r, label: r }));
            const currentRole = item.roles[0] ?? item.allowed_roles[0] ?? '';

            return (
              <div
                key={item.app_slug}
                className="flex flex-col gap-3 rounded-xl border border-border bg-surface-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-text">{item.app_name}</span>
                    <Badge variant={item.enabled ? 'default' : 'outline'}>
                      {item.enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                    {!item.app_is_active && <Badge variant="secondary">App Inactive</Badge>}
                  </div>
                  {item.app_description && (
                    <p className="text-xs text-muted">{item.app_description}</p>
                  )}
                  {item.updated_at && (
                    <p className="text-xs text-muted">
                      Last updated {formatDateTime(item.updated_at)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  {item.enabled && roleOptions.length > 0 && (
                    <div className="w-36">
                      <FormSelectField
                        label="Role"
                        placeholder=""
                        options={roleOptions}
                        value={currentRole}
                        disabled={disabled || upsertMutation.isPending}
                        onChange={(nextRole) => handleRoleChange(item, nextRole)}
                      />
                    </div>
                  )}

                  {item.enabled && (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={`expiry-${item.app_slug}`}
                        className="text-xs font-medium text-muted"
                      >
                        Expires (optional)
                      </label>
                      <input
                        id={`expiry-${item.app_slug}`}
                        type="date"
                        value={expiryInputValue}
                        disabled={disabled || upsertMutation.isPending}
                        onChange={(e) => handleExpiryChange(item, e.target.value)}
                        className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
                      />
                    </div>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant={item.enabled ? 'outline' : 'default'}
                    disabled={disabled || !item.app_is_active || upsertMutation.isPending}
                    onClick={() => handleToggle(item)}
                  >
                    {item.enabled ? 'Revoke Access' : 'Enable Access'}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </SectionCard>
  );
}
