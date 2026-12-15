import { useState } from 'react';

import { Unlink } from 'lucide-react';

import {
  AlertBanner,
  Badge,
  Button,
  Dialog,
  FormInputField,
  FormSelectField,
  SectionCard,
} from '@/components/ui';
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

interface PendingGrantDraft {
  role: string;
  expiresDate: string;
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

  const [drafts, setDrafts] = useState<Record<string, PendingGrantDraft>>({});
  const [confirmUnlinkOpen, setConfirmUnlinkOpen] = useState(false);
  const [unlinkedSuccess, setUnlinkedSuccess] = useState(false);

  if (!canManage) {
    return null;
  }

  const items = accessQuery.data ?? [];
  const actorAuthId = authState?.session?.user?.id ?? null;

  const getDraft = (item: MemberAppAccessItem): PendingGrantDraft => {
    const existing = drafts[item.app_slug];
    if (existing) return existing;
    return {
      role: item.roles[0] ?? item.allowed_roles[0] ?? '',
      expiresDate: item.expires_at ? item.expires_at.slice(0, 10) : '',
    };
  };

  const updateDraft = (item: MemberAppAccessItem, patch: Partial<PendingGrantDraft>) => {
    const current = getDraft(item);
    setDrafts((prev) => ({
      ...prev,
      [item.app_slug]: { ...current, ...patch },
    }));
  };

  const handleToggle = async (item: MemberAppAccessItem) => {
    const nextEnabled = !item.enabled;
    const draft = getDraft(item);
    const expiresAt =
      nextEnabled && draft.expiresDate
        ? new Date(`${draft.expiresDate}T23:59:59Z`).toISOString()
        : null;

    await upsertMutation.mutateAsync({
      userId: memberId,
      appSlug: item.app_slug,
      enabled: nextEnabled,
      roles: nextEnabled && draft.role ? [draft.role] : [],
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
    setConfirmUnlinkOpen(false);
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
            variant="destructive"
            disabled={disabled || manageMutation.isPending}
            onClick={() => setConfirmUnlinkOpen(true)}
          >
            <Unlink className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            Unlink Google Account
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
            const roleOptions = item.allowed_roles.map((r) => ({ value: r, label: r }));
            const draft = getDraft(item);
            const displayRole = item.enabled
              ? (item.roles[0] ?? item.allowed_roles[0] ?? '')
              : draft.role;
            const displayExpiry = item.enabled
              ? item.expires_at
                ? item.expires_at.slice(0, 10)
                : ''
              : draft.expiresDate;
            const fieldsDisabled =
              disabled || item.enabled || !item.app_is_active || upsertMutation.isPending;

            return (
              <div
                key={item.app_slug}
                className="flex flex-col gap-4 rounded-xl border border-border bg-surface-subtle p-4 lg:flex-row lg:items-center lg:justify-between"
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

                <div className="flex flex-wrap items-end gap-3">
                  {roleOptions.length > 0 && (
                    <div className="w-40">
                      <FormSelectField
                        label="Role"
                        placeholder=""
                        options={roleOptions}
                        value={displayRole}
                        disabled={fieldsDisabled}
                        onChange={(nextRole) => updateDraft(item, { role: nextRole })}
                      />
                    </div>
                  )}

                  <div className="w-44">
                    <FormInputField
                      id={`expiry-${item.app_slug}`}
                      label="Expires"
                      type="date"
                      value={displayExpiry}
                      disabled={fieldsDisabled}
                      onChange={(e) => updateDraft(item, { expiresDate: e.target.value })}
                    />
                  </div>

                  <Button
                    type="button"
                    size="md"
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

      <Dialog
        isOpen={confirmUnlinkOpen}
        onClose={() => setConfirmUnlinkOpen(false)}
        role="alertdialog"
        size="md"
      >
        <Dialog.Header showCloseButton>
          <Dialog.Title>Unlink Google Account?</Dialog.Title>
          <Dialog.Description>
            This detaches the linked Google login from this member&apos;s profile so they can
            connect a different Google account on their next sign-in.
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          <p className="text-sm text-muted">
            Use this only if the wrong Google account was linked or the volunteer is permanently
            switching Google accounts. Their member profile and connected app grants will not be
            deleted.
          </p>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            type="button"
            variant="outline"
            disabled={manageMutation.isPending}
            onClick={() => setConfirmUnlinkOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={manageMutation.isPending}
            onClick={handleUnlinkAuth}
          >
            {manageMutation.isPending ? 'Unlinking…' : 'Unlink Google Account'}
          </Button>
        </Dialog.Footer>
      </Dialog>
    </SectionCard>
  );
}
