import { useState } from 'react';

import { toast } from 'sonner';

import { AlertBanner, Button, Dialog, FormSelectField } from '@/components/ui';
import { useBulkSetAppAccessMutation, useConnectedAppsQuery } from '@/hooks/domain/connected-apps';

interface BulkSetAppAccessDialogProps {
  isOpen: boolean;
  selectedUserIds: string[];
  onClose: () => void;
  onSuccess: () => void;
}

export function BulkSetAppAccessDialog({
  isOpen,
  selectedUserIds,
  onClose,
  onSuccess,
}: BulkSetAppAccessDialogProps) {
  const appsQuery = useConnectedAppsQuery(isOpen);
  const bulkMutation = useBulkSetAppAccessMutation();

  const [selectedAppSlug, setSelectedAppSlug] = useState('');
  const [actionMode, setActionMode] = useState<'enable' | 'revoke'>('enable');
  const [selectedRole, setSelectedRole] = useState('');

  const apps = (appsQuery.data ?? []).filter((app) => app.is_active);
  const effectiveAppSlug = selectedAppSlug || apps[0]?.slug || '';
  const selectedApp = apps.find((app) => app.slug === effectiveAppSlug) ?? null;

  const appOptions = apps.map((app) => ({
    value: app.slug,
    label: app.name,
  }));

  const roleOptions = (selectedApp?.allowed_roles ?? []).map((role) => ({
    value: role,
    label: role,
  }));

  const effectiveRole = selectedRole || selectedApp?.allowed_roles[0] || '';

  const handleApply = async () => {
    if (!effectiveAppSlug || selectedUserIds.length === 0) return;
    const isEnabling = actionMode === 'enable';
    const roles = isEnabling && effectiveRole ? [effectiveRole] : [];
    const actionLabel = isEnabling ? 'Enabled' : 'Revoked';
    const appDisplayName = selectedApp?.name ?? effectiveAppSlug;
    try {
      const count = await bulkMutation.mutateAsync({
        appSlug: effectiveAppSlug,
        userIds: selectedUserIds,
        enabled: isEnabling,
        roles,
      });
      toast.success(`${actionLabel} ${appDisplayName} access for ${count} member(s).`);
      onSuccess();
      onClose();
    } catch {
      // Displayed in AlertBanner
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="lg">
      <Dialog.Header showCloseButton>
        <Dialog.Title>Set Connected App Access</Dialog.Title>
        <Dialog.Description>
          Update connected app access for {selectedUserIds.length} selected member(s).
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {bulkMutation.isError && (
          <AlertBanner
            variant="error"
            title="Unable to update app access"
            description={bulkMutation.error.message}
          />
        )}

        {appsQuery.isLoading ? (
          <p className="text-sm text-muted py-4 text-center">Loading connected apps…</p>
        ) : apps.length === 0 ? (
          <AlertBanner
            variant="info"
            title="No active connected apps"
            description="Register and activate a connected app in Settings → Connected Apps first."
          />
        ) : (
          <>
            <FormSelectField
              label="Connected App"
              placeholder=""
              options={appOptions}
              value={effectiveAppSlug}
              onChange={(slug) => {
                setSelectedAppSlug(slug);
                setSelectedRole('');
              }}
            />

            <FormSelectField
              label="Action"
              placeholder=""
              options={[
                { value: 'enable', label: 'Enable Access' },
                { value: 'revoke', label: 'Revoke Access' },
              ]}
              value={actionMode}
              onChange={(val) => setActionMode(val === 'revoke' ? 'revoke' : 'enable')}
            />

            {actionMode === 'enable' && roleOptions.length > 0 && (
              <FormSelectField
                label="Role"
                placeholder=""
                options={roleOptions}
                value={effectiveRole}
                onChange={setSelectedRole}
              />
            )}
          </>
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={onClose} disabled={bulkMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="button"
          variant={actionMode === 'revoke' ? 'destructive' : 'default'}
          disabled={bulkMutation.isPending || apps.length === 0 || selectedUserIds.length === 0}
          onClick={handleApply}
        >
          {bulkMutation.isPending
            ? 'Updating…'
            : actionMode === 'revoke'
              ? `Revoke for ${selectedUserIds.length}`
              : `Enable for ${selectedUserIds.length}`}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
