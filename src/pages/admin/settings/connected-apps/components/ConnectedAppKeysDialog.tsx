import { useState } from 'react';

import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { AlertBanner, Badge, Button, Dialog, FormInputField } from '@/components/ui';
import {
  useConnectedAppKeysQuery,
  useManageConnectedAppMutation,
} from '@/hooks/domain/connected-apps';
import type { ConnectedApp } from '@/lib/domain/connected-apps';
import { formatDateTime } from '@/lib/infrastructure';

interface CreateKeyFormValues {
  label: string;
}

interface ConnectedAppKeysDialogProps {
  open: boolean;
  app: ConnectedApp | null;
  onClose: () => void;
}

export function ConnectedAppKeysDialog({ open, app, onClose }: ConnectedAppKeysDialogProps) {
  const keysQuery = useConnectedAppKeysQuery(open && app ? app.slug : null);
  const mutation = useManageConnectedAppMutation();

  const [newPlaintextKey, setNewPlaintextKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { register, handleSubmit, reset } = useForm<CreateKeyFormValues>({
    defaultValues: { label: 'Primary' },
  });

  const keys = keysQuery.data ?? [];
  const activeKeys = keys.filter((k) => !k.revoked_at);
  const canCreateKey = activeKeys.length < 2;

  const handleClose = () => {
    setNewPlaintextKey(null);
    setCopied(false);
    mutation.reset();
    onClose();
  };

  const handleCreateKey = async (values: CreateKeyFormValues) => {
    if (!app) return;
    setNewPlaintextKey(null);
    setCopied(false);
    const label = values.label.trim() || 'Primary';

    try {
      const result = await mutation.mutateAsync({
        action: 'create_key',
        app_slug: app.slug,
        label,
      });
      if (result.plaintext_key) {
        setNewPlaintextKey(result.plaintext_key);
      }
      reset({ label: 'Rotation Key' });
    } catch {
      // Displayed via mutation.error
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!app) return;
    try {
      await mutation.mutateAsync({
        action: 'revoke_key',
        app_slug: app.slug,
        key_id: keyId,
      });
    } catch {
      // Displayed via mutation.error
    }
  };

  const handleCopy = async () => {
    if (!newPlaintextKey) return;
    try {
      await navigator.clipboard.writeText(newPlaintextKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: user can manually select the key text
    }
  };

  return (
    <Dialog isOpen={open} onClose={handleClose} size="4xl">
      <Dialog.Header showCloseButton>
        <Dialog.Title>API Keys — {app?.name}</Dialog.Title>
        <Dialog.Description>
          Up to 2 active keys are allowed per app for zero-downtime key rotation. Plaintext keys are
          shown only once upon creation.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {mutation.isError && (
          <AlertBanner
            variant="error"
            title="Key operation failed"
            description={mutation.error.message}
          />
        )}

        {newPlaintextKey && (
          <AlertBanner
            variant="warning"
            title="Copy this API key now — it will not be shown again"
            description={
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="block flex-1 break-all rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-text">
                  {newPlaintextKey}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  className="shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Copy Key
                    </>
                  )}
                </Button>
              </div>
            }
          />
        )}

        <form
          onSubmit={handleSubmit(handleCreateKey)}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface-subtle p-4 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <FormInputField
              label="New Key Label"
              placeholder="e.g. Production Primary or Rotation 2026-12"
              disabled={!canCreateKey || mutation.isPending}
              registration={register('label')}
            />
          </div>
          <Button
            type="submit"
            variant="default"
            disabled={!canCreateKey || mutation.isPending}
            className="shrink-0"
          >
            <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
            {mutation.isPending ? 'Generating…' : 'Generate Key'}
          </Button>
        </form>

        {!canCreateKey && (
          <p className="text-xs text-muted">
            Maximum of 2 active keys reached. Revoke an existing key before generating a new one.
          </p>
        )}

        <div className="max-h-72 overflow-y-auto pr-1 space-y-2">
          {keysQuery.isLoading && (
            <p className="py-4 text-center text-sm text-muted">Loading API keys…</p>
          )}
          {!keysQuery.isLoading && keys.length === 0 && (
            <p className="py-4 text-center text-sm text-muted">
              No API keys generated yet for this app.
            </p>
          )}
          {!keysQuery.isLoading &&
            keys.length > 0 &&
            keys.map((key) => {
              const isRevoked = Boolean(key.revoked_at);
              return (
                <div
                  key={key.id}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <KeyRound className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
                      <span className="font-medium text-sm text-text">{key.label}</span>
                      <Badge variant={isRevoked ? 'outline' : 'default'}>
                        {isRevoked ? 'Revoked' : 'Active'}
                      </Badge>
                    </div>
                    <p className="font-mono text-xs text-muted">{key.key_prefix}…</p>
                    <p className="text-xs text-muted">
                      Created {formatDateTime(key.created_at)}
                      {key.last_used_at ? ` • Last used ${formatDateTime(key.last_used_at)}` : ''}
                      {key.revoked_at ? ` • Revoked ${formatDateTime(key.revoked_at)}` : ''}
                    </p>
                  </div>

                  {!isRevoked && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={mutation.isPending}
                      onClick={() => handleRevokeKey(key.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Revoke
                    </Button>
                  )}
                </div>
              );
            })}
        </div>
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={handleClose}>
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
