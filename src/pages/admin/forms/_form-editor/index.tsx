import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { type SubmitHandler, useForm, useWatch } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { EntityBlueprintAiModal } from '@/components/domain/ai-generator';
import { AdminPageShell } from '@/components/layout';
import {
  AiBrandIcon,
  Button,
  CheckboxField,
  FormInputField,
  FormSelectField,
  SlugField,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FormMarkdownField } from '@/components/ui/FormMarkdownField';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import { useAdminFormQuery, useFormFieldsQuery, useSaveFormMutation } from '@/hooks/domain/forms';
import { useSlugGeneration } from '@/hooks/utils';
import type { EntityBlueprintMetadata } from '@/lib/domain/ai-generator';
import {
  type AdminFormInput,
  adminFormInputSchema,
  resolveFormMemberLookupMode,
} from '@/lib/domain/forms';
import { toDatetimeLocal } from '@/lib/infrastructure';

import { FormNavigationLinks, PublishFormActionButton } from '../components';
import { PublishFormRequirementsChecker } from './components';

export function FormEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditing = Boolean(id);

  const { data: existingForm, isLoading } = useAdminFormQuery(id);
  const { data: formFields } = useFormFieldsQuery(id, true);
  const saveFormMutation = useSaveFormMutation();

  const [isArchiveConfirmOpen, setIsArchiveConfirmOpen] = useState(false);
  const [isRestoreToDraftConfirmOpen, setIsRestoreToDraftConfirmOpen] = useState(false);
  const [isAiGeneratorOpen, setIsAiGeneratorOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors },
  } = useForm<AdminFormInput>({
    resolver: zodResolver(adminFormInputSchema),
    values: existingForm
      ? {
          title: existingForm.title,
          slug: existingForm.slug,
          description: existingForm.description ?? '',
          status: existingForm.status,
          duplicate_policy: existingForm.duplicate_policy,
          audience: existingForm.audience,
          submission_opens_at: toDatetimeLocal(existingForm.submission_opens_at),
          submission_closes_at: toDatetimeLocal(existingForm.submission_closes_at),
          metadata: {
            ...((existingForm.metadata as Record<string, unknown> | null) ?? {}),
            member_lookup_mode: resolveFormMemberLookupMode(
              existingForm.metadata as Record<string, unknown> | null,
            ),
          },
        }
      : undefined,
    defaultValues: {
      title: '',
      slug: '',
      description: '',
      status: 'draft',
      duplicate_policy: 'block',
      audience: 'members',
      submission_opens_at: '',
      submission_closes_at: '',
      metadata: {
        send_email_after_completion: false,
        member_lookup_mode: 'both',
      },
    },
  });

  const { slugValue, onSlugChange } = useSlugGeneration(isEditing, watch, setValue);

  const onSubmit: SubmitHandler<AdminFormInput> = async (data) => {
    let form: Awaited<ReturnType<typeof saveFormMutation.mutateAsync>> | undefined;
    try {
      form = await saveFormMutation.mutateAsync({ id, data });
    } catch (err) {
      console.error('Failed to save form:', err);
      return;
    }

    if (form && form.id) {
      navigate(toRoute('adminFormFields', { id: form.id }));
    } else {
      navigate(ROUTE_PATHS.adminForms);
    }
  };

  async function handleUpdateStatus(newStatus: 'published' | 'draft' | 'archived') {
    if (!existingForm || !id) return;
    const description = existingForm.description ?? '';
    const metadata = existingForm.metadata ?? {};
    try {
      await saveFormMutation.mutateAsync({
        id,
        data: {
          title: existingForm.title,
          slug: existingForm.slug,
          description,
          status: newStatus,
          duplicate_policy: existingForm.duplicate_policy,
          audience: existingForm.audience,
          submission_opens_at: existingForm.submission_opens_at ?? null,
          submission_closes_at: existingForm.submission_closes_at ?? null,
          metadata,
        },
      });
      toast.success(`${existingForm.title} status is now ${newStatus}`);
    } catch {
      toast.error(`Failed to mark ${existingForm.title} as ${newStatus}`);
    }
  }

  const handleApplyFromAi = (metadata: EntityBlueprintMetadata) => {
    setValue('title', metadata.title, { shouldDirty: true, shouldValidate: true });
    setValue('slug', metadata.slug, { shouldDirty: true, shouldValidate: true });
    setValue('description', metadata.description, { shouldDirty: true });
    setValue('duplicate_policy', metadata.duplicate_policy, { shouldDirty: true });
    setValue('audience', metadata.audience, { shouldDirty: true });
    if (metadata.submission_opens_at !== undefined) {
      setValue('submission_opens_at', toDatetimeLocal(metadata.submission_opens_at), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
    if (metadata.submission_closes_at !== undefined) {
      setValue('submission_closes_at', toDatetimeLocal(metadata.submission_closes_at), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  const navLinks =
    isEditing && id ? <FormNavigationLinks formId={id} currentSection="form" /> : undefined;

  let headerActions;
  if (isEditing && existingForm) {
    headerActions = (
      <div className="flex w-full flex-col items-stretch gap-2 sm:flex-row sm:items-center md:w-auto md:justify-end">
        {existingForm.status !== 'published' && (
          <>
            {existingForm.status === 'archived' ? (
              <Button
                type="button"
                variant="default"
                disabled={saveFormMutation.isPending}
                onClick={() => setIsRestoreToDraftConfirmOpen(true)}
              >
                Move to Draft
              </Button>
            ) : (
              <PublishFormActionButton
                form={existingForm}
                fieldsCount={formFields?.length ?? 0}
                isPending={saveFormMutation.isPending}
                onPublish={() => handleUpdateStatus('published')}
                triggerStyle="button"
              />
            )}
          </>
        )}
        {existingForm.status !== 'archived' && (
          <Button
            type="button"
            variant="destructive"
            disabled={saveFormMutation.isPending}
            onClick={() => setIsArchiveConfirmOpen(true)}
          >
            Archive
          </Button>
        )}

        {existingForm.status !== 'archived' && (
          <ConfirmDialog
            isOpen={isArchiveConfirmOpen}
            title="Archive Form"
            description={
              <>
                Are you sure you want to archive{' '}
                <span className="font-medium text-text">"{existingForm.title}"</span>? Archived
                forms are no longer visible to respondents. You can publish the form again to
                restore it.
              </>
            }
            confirmLabel="Archive"
            confirmLoadingLabel="Archiving..."
            confirmVariant="destructive"
            isPending={saveFormMutation.isPending}
            onConfirm={async () => {
              await handleUpdateStatus('archived');
              setIsArchiveConfirmOpen(false);
            }}
            onCancel={() => setIsArchiveConfirmOpen(false)}
          />
        )}

        {existingForm.status === 'archived' && (
          <ConfirmDialog
            isOpen={isRestoreToDraftConfirmOpen}
            title="Move Form to Draft"
            description={
              <>
                Move <span className="font-medium text-text">"{existingForm.title}"</span> back to
                draft? This will keep it hidden from the public until it is published again.
              </>
            }
            confirmLabel="Move to Draft"
            confirmLoadingLabel="Updating..."
            confirmVariant="default"
            isPending={saveFormMutation.isPending}
            onConfirm={async () => {
              await handleUpdateStatus('draft');
              setIsRestoreToDraftConfirmOpen(false);
            }}
            onCancel={() => setIsRestoreToDraftConfirmOpen(false)}
          />
        )}
      </div>
    );
  } else if (!isEditing) {
    headerActions = (
      <Button
        type="button"
        variant="outline"
        onClick={() => setIsAiGeneratorOpen(true)}
        className="w-full sm:w-auto"
      >
        <AiBrandIcon className="mr-1.5 h-4 w-4 text-primary" />
        Draft with Hub AI
      </Button>
    );
  }

  const watchedStatus = useWatch({ control, name: 'status' });
  const watchedTitle = useWatch({ control, name: 'title' });
  const watchedSlug = useWatch({ control, name: 'slug' });
  const watchedAudience = useWatch({ control, name: 'audience' });
  const watchedMemberLookupMode = useWatch({ control, name: 'metadata.member_lookup_mode' });

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Forms', to: ROUTE_PATHS.adminForms },
          { label: isEditing ? (existingForm?.title ?? 'Edit Form') : 'New Form' },
        ]}
        navLinks={navLinks}
        title={isEditing ? (existingForm?.title ?? 'Edit Form') : 'Create New Form'}
        description="Set title, slug, audience, and submission policies."
        actions={headerActions}
      />

      <AdminPageShell.Content isLoading={isEditing && isLoading}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-4">
            <h3 className="text-lg font-semibold text-text">Basic Details</h3>

            <FormInputField
              label="Form Title"
              registration={register('title')}
              error={errors.title?.message}
              placeholder="e.g. Area Reservation Form"
              required
            />

            <SlugField
              value={slugValue}
              isEditMode={isEditing}
              onChange={onSlugChange}
              error={errors.slug?.message}
            />

            <FormMarkdownField
              control={control}
              name="description"
              label="Description"
              placeholder="Optional description or instructions for respondents..."
            />
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-text">Submission Window</h3>
              <p className="mt-1 text-sm text-muted">
                Optional open and close schedule. Leave blank to keep submissions always open while
                published.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInputField
                id="form-submission-opens-at"
                label="Submission Opens"
                registration={register('submission_opens_at')}
                error={errors.submission_opens_at?.message}
                type="datetime-local"
              />

              <FormInputField
                id="form-submission-closes-at"
                label="Submission Closes"
                registration={register('submission_closes_at')}
                error={errors.submission_closes_at?.message}
                type="datetime-local"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 space-y-4">
            <h3 className="text-lg font-semibold text-text">Form Settings & Policies</h3>

            <FormSelectField
              id="form-audience"
              label="Audience"
              value={watchedAudience}
              registration={register('audience')}
              error={errors.audience?.message}
              placeholder=""
              options={[
                { label: 'Members Only', value: 'members' },
                { label: 'Signed-in Members Only', value: 'signed_in_members' },
                { label: 'Public Only', value: 'public' },
                { label: 'Members and Public', value: 'members_and_public' },
              ]}
            />

            {watchedAudience !== 'public' && watchedAudience !== 'signed_in_members' && (
              <FormSelectField
                id="form-member-lookup-mode"
                label="Member Lookup Method"
                value={
                  typeof watchedMemberLookupMode === 'string' ? watchedMemberLookupMode : 'both'
                }
                registration={register('metadata.member_lookup_mode')}
                placeholder=""
                options={[
                  { label: 'Both (RFID / Member ID & Name)', value: 'both' },
                  { label: 'RFID / Member ID Only', value: 'rfid' },
                  { label: 'Name Only', value: 'name' },
                ]}
              />
            )}

            <FormSelectField
              label="Duplicate Submission Policy"
              value={useWatch({ control, name: 'duplicate_policy' })}
              registration={register('duplicate_policy')}
              error={errors.duplicate_policy?.message}
              options={[
                { label: 'Block Duplicate Submissions', value: 'block' },
                { label: 'Allow Update Existing Submission', value: 'allow_update' },
                { label: 'Allow Multiple Submissions', value: 'allow_multiple' },
                { label: 'Allow Multiple with Update', value: 'allow_multiple_update' },
              ]}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CheckboxField
                id="send-email-after-completion"
                label="Send email after completion"
                description="Send an email confirmation when submission is completed"
                registration={register('metadata.send_email_after_completion')}
              />
              <CheckboxField
                id="requires-approval"
                label="Require Approval"
                description="Submissions will enter the approval workflow before being accepted"
                registration={register('metadata.requires_approval')}
              />
            </div>

            {Boolean(useWatch({ control, name: 'metadata.requires_approval' })) && (
              <FormInputField
                label="Designated Reviewer Email (Optional)"
                placeholder="leader@example.com"
                registration={register('metadata.approver_email')}
                error={
                  (errors.metadata as Record<string, { message?: string }> | undefined)
                    ?.approver_email?.message
                }
              />
            )}
          </div>

          {isEditing && (existingForm?.status === 'draft' || watchedStatus === 'draft') && (
            <PublishFormRequirementsChecker
              formValues={{
                title: watchedTitle,
                slug: watchedSlug,
                fieldsCount: formFields?.length ?? 0,
              }}
            />
          )}

          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row [&>button]:w-full sm:[&>button]:w-auto">
            <Button
              type="button"
              variant="primaryOutline"
              size="lg"
              disabled={saveFormMutation.isPending}
              onClick={() => navigate(ROUTE_PATHS.adminForms)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="default"
              size="lg"
              disabled={saveFormMutation.isPending}
              className="w-full sm:w-auto"
            >
              {(() => {
                if (saveFormMutation.isPending) return 'Saving...';
                return isEditing ? 'Save Changes' : 'Next: Manage Fields';
              })()}
            </Button>
          </div>
        </form>

        {isAiGeneratorOpen && (
          <EntityBlueprintAiModal
            isOpen={isAiGeneratorOpen}
            onClose={() => setIsAiGeneratorOpen(false)}
            domain="form"
            mode="create"
            onApplyToForm={handleApplyFromAi}
            onCreatedSuccess={(formId) => {
              navigate(toRoute('adminFormFields', { id: formId }));
            }}
          />
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
