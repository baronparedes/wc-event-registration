import { useEffect } from 'react';

import { useForm, useWatch } from 'react-hook-form';

import { AlertBanner, Button, Dialog, FormInputField, FormTextareaField } from '@/components/ui';
import { ConnectedAppIcon } from '@/components/ui/ConnectedAppIcon';
import { useManageConnectedAppMutation } from '@/hooks/domain/connected-apps';
import type { ConnectedApp } from '@/lib/domain/connected-apps';

interface ConnectedAppFormValues {
  slug: string;
  name: string;
  description: string;
  icon_url: string;
  launch_url: string;
  redirect_urls: string;
  allowed_roles: string;
  webhook_url: string;
  webhook_secret_vault_name: string;
  is_active: boolean;
}

interface ConnectedAppFormDialogProps {
  open: boolean;
  app: ConnectedApp | null;
  onClose: () => void;
}

function getDefaultValues(app: ConnectedApp | null): ConnectedAppFormValues {
  if (!app) {
    return {
      slug: '',
      name: '',
      description: '',
      icon_url: '',
      launch_url: '',
      redirect_urls: '',
      allowed_roles: '',
      webhook_url: '',
      webhook_secret_vault_name: '',
      is_active: true,
    };
  }
  return {
    slug: app.slug,
    name: app.name,
    description: app.description ?? '',
    icon_url: app.icon_url ?? '',
    launch_url: app.launch_url ?? '',
    redirect_urls: (app.redirect_urls ?? []).join('\n'),
    allowed_roles: (app.allowed_roles ?? []).join(', '),
    webhook_url: app.webhook_url ?? '',
    webhook_secret_vault_name: app.webhook_secret_vault_name ?? '',
    is_active: app.is_active,
  };
}

export function ConnectedAppFormDialog({ open, app, onClose }: ConnectedAppFormDialogProps) {
  const isEditing = Boolean(app);
  const mutation = useManageConnectedAppMutation();

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ConnectedAppFormValues>({
    defaultValues: getDefaultValues(app),
  });

  const watchedIconUrl = useWatch({ control, name: 'icon_url' });
  const watchedName = useWatch({ control, name: 'name' });

  useEffect(() => {
    if (open) {
      reset(getDefaultValues(app));
    }
  }, [open, app, reset]);

  const onSubmit = async (values: ConnectedAppFormValues) => {
    const redirectUrls = values.redirect_urls
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const allowedRoles = values.allowed_roles
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean);

    const common = {
      slug: values.slug.trim().toLowerCase(),
      name: values.name.trim(),
      description: values.description.trim(),
      icon_url: values.icon_url.trim() || null,
      launch_url: values.launch_url.trim() || null,
      redirect_urls: redirectUrls,
      allowed_roles: allowedRoles,
      webhook_url: values.webhook_url.trim() || null,
      webhook_secret_vault_name: values.webhook_secret_vault_name.trim() || null,
      is_active: values.is_active,
    };

    try {
      if (isEditing) {
        await mutation.mutateAsync({ action: 'update', ...common });
      } else {
        await mutation.mutateAsync({ action: 'create', ...common });
      }
      onClose();
    } catch {
      // Error displayed via mutation.error
    }
  };

  return (
    <Dialog isOpen={open} onClose={onClose} size="4xl">
      <Dialog.Header showCloseButton>
        <Dialog.Title>{isEditing ? `Edit ${app?.name}` : 'Register Connected App'}</Dialog.Title>
        <Dialog.Description>
          Configure redirect allowlist, app roles, and optional revocation webhook settings.
        </Dialog.Description>
      </Dialog.Header>

      <form onSubmit={handleSubmit(onSubmit)}>
        <Dialog.Body className="space-y-6">
          {mutation.isError && (
            <AlertBanner
              variant="error"
              title="Unable to save connected app"
              description={mutation.error.message}
            />
          )}

          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-text">App Details</h3>
              <p className="text-xs text-muted">
                Basic information shown to volunteers on the sign-in screen and their profile.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
              <FormInputField
                label="App Name"
                required
                placeholder="Volunteer Portal"
                error={errors.name?.message}
                registration={register('name', { required: 'App name is required' })}
              />
              <FormInputField
                label="Slug"
                required
                placeholder="volunteer-portal"
                disabled={isEditing}
                error={errors.slug?.message}
                registration={register('slug', {
                  required: 'Slug is required',
                  pattern: {
                    value: /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
                    message: '3–64 lowercase letters, numbers, or hyphens',
                  },
                })}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
              <FormInputField
                label="Launch URL"
                placeholder="https://app.example.com"
                registration={register('launch_url')}
              />
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <FormInputField
                    label="Logo / Icon URL"
                    placeholder="https://app.example.com/logo.png"
                    registration={register('icon_url')}
                  />
                </div>
                <ConnectedAppIcon
                  iconUrl={watchedIconUrl}
                  name={watchedName || 'Connected App'}
                  size="md"
                />
              </div>
            </div>

            <FormTextareaField
              label="Description"
              rows={2}
              textareaClassName="resize-none"
              placeholder="Brief description shown to members on /connect and /profile"
              registration={register('description')}
            />
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <div>
              <h3 className="text-sm font-semibold text-text">Authentication &amp; Access</h3>
              <p className="text-xs text-muted">
                Callback allowlist and per-member role choices managed from Welcome Hub.
              </p>
            </div>

            <FormTextareaField
              label="Allowed Redirect URLs (one exact URL per line)"
              rows={3}
              textareaClassName="resize-none font-mono text-xs"
              placeholder={
                'https://app.example.com/auth/welcome-hub/callback\nhttp://localhost:4318/auth/welcome-hub/callback'
              }
              registration={register('redirect_urls')}
            />

            <FormInputField
              label="Role Options"
              placeholder="e.g. operator, lead (leave blank for on/off only)"
              registration={register('allowed_roles')}
            />

            <label className="flex items-center gap-2.5 text-sm text-text cursor-pointer pt-1">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border accent-primary"
                {...register('is_active')}
              />
              <span>App is active (disabling revokes access for all linked users)</span>
            </label>
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <div>
              <h3 className="text-sm font-semibold text-text">Revocation Webhook</h3>
              <p className="text-xs text-muted">
                Notify the app server immediately when a member&apos;s access is turned off or
                expires.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
              <FormInputField
                label="Revocation Webhook URL"
                placeholder="https://app.example.com/api/webhooks/welcome-hub"
                registration={register('webhook_url')}
              />
              <FormInputField
                label="Webhook Signing Secret Name"
                placeholder="Supabase Vault secret name"
                registration={register('webhook_secret_vault_name')}
              />
            </div>
          </div>
        </Dialog.Body>

        <Dialog.Footer>
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="default" disabled={mutation.isPending}>
            {mutation.isPending && 'Saving…'}
            {!mutation.isPending && (isEditing ? 'Save Changes' : 'Register App')}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}
