import { useMemo, useState } from 'react';

import { FormInput, Settings } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import {
  InteractiveFieldsPreview,
  PreviewControlsBar,
  type PreviewRespondentMode,
  filterActiveFormFieldsForPreview,
} from '@/components/domain/preview';
import { AdminPageShell } from '@/components/layout';
import { AlertBanner, Button } from '@/components/ui';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useAdminFormQuery, useFormFieldsQuery } from '@/hooks/domain/forms';
import { type AdminForm, getFormSubmissionAvailability } from '@/lib/domain/forms';
import { formatDateTime } from '@/lib/infrastructure';
import { FormNavigationLinks } from '@/pages/admin/forms/components';
import { FormHeaderCard } from '@/pages/forms/[slug]/submit/components';

function buildFormStatusNotice(form: AdminForm): {
  notice: string;
  variant: 'info' | 'warning';
} {
  if (form.status === 'draft') {
    return {
      notice:
        'Status: Draft — This form is not published yet and is hidden from respondents. You can test all fields and validations here.',
      variant: 'warning',
    };
  }

  if (form.status === 'archived') {
    return {
      notice:
        'Status: Archived — This form is archived and no longer accepts live submissions. You can still test its fields here.',
      variant: 'warning',
    };
  }

  const availability = getFormSubmissionAvailability(form);
  if (availability.status === 'unavailable') {
    if (availability.reason === 'not_open_yet') {
      const opensLabel = form.submission_opens_at
        ? ` (opens ${formatDateTime(form.submission_opens_at)})`
        : '';
      return {
        notice: `Status: Published (Upcoming)${opensLabel} — Live respondents cannot submit yet, but you can test validations here.`,
        variant: 'warning',
      };
    }

    const closesLabel = form.submission_closes_at
      ? ` (closed ${formatDateTime(form.submission_closes_at)})`
      : '';
    return {
      notice: `Status: Published (Closed)${closesLabel} — Live submissions are closed, but you can test validations here.`,
      variant: 'warning',
    };
  }

  return {
    notice:
      'Status: Published & Open — Live respondents can currently submit this form. Submissions here are simulated only.',
    variant: 'info',
  };
}

export function AdminFormPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdminAuthQuery();
  const canWrite = can('canWriteAdminData');

  const { data: form, isLoading: formLoading, isError: formError } = useAdminFormQuery(id);
  const { data: fields, isLoading: fieldsLoading } = useFormFieldsQuery(id, true);

  const [selectedMode, setSelectedMode] = useState<PreviewRespondentMode | null>(null);

  const isLoading = formLoading || fieldsLoading;
  const audience = form?.audience ?? 'members';
  const canToggleAudience = audience === 'members_and_public';
  let effectiveMode: PreviewRespondentMode = 'member';
  if (canToggleAudience) {
    effectiveMode = selectedMode ?? 'member';
  } else if (audience === 'public') {
    effectiveMode = 'guest';
  }

  let audienceBadgeLabel = 'Members Only';
  if (audience === 'public') {
    audienceBadgeLabel = 'Public Only';
  } else if (audience === 'signed_in_members') {
    audienceBadgeLabel = 'Signed-in Members Only';
  }

  const activeFields = useMemo(
    () => filterActiveFormFieldsForPreview(fields ?? [], effectiveMode),
    [fields, effectiveMode],
  );

  const fieldsSignature = activeFields.map((field) => `${field.id}:${field.field_key}`).join('|');

  const statusMeta = form ? buildFormStatusNotice(form) : null;
  const navLinks = id ? <FormNavigationLinks formId={id} currentSection="preview" /> : undefined;

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Forms', to: ROUTE_PATHS.adminForms },
          {
            label: form?.title ?? 'Form',
            to: id && canWrite ? toRoute('adminFormDetail', { id }) : undefined,
          },
          { label: 'Preview' },
        ]}
        navLinks={navLinks}
        title="Form Preview"
        description={
          form
            ? `Test layout, conditional visibility, and validations for ${form.title}`
            : 'Test form layout and validations without saving data'
        }
        actions={
          id && canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline">
                <Link to={toRoute('adminFormFields', { id })}>
                  <FormInput className="mr-1.5 h-4 w-4" />
                  Manage Fields
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={toRoute('adminFormDetail', { id })}>
                  <Settings className="mr-1.5 h-4 w-4" />
                  Edit Form
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading form preview...">
        {formError || !form ? (
          <AlertBanner
            variant="error"
            description={
              <>
                Form not found.{' '}
                <Link className="underline" to={ROUTE_PATHS.adminForms}>
                  Back to forms
                </Link>
              </>
            }
          />
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {statusMeta && (
              <PreviewControlsBar
                entityLabel="form"
                statusNotice={statusMeta.notice}
                statusVariant={statusMeta.variant}
                canToggleAudience={canToggleAudience}
                audienceBadgeLabel={audienceBadgeLabel}
                respondentMode={effectiveMode}
                onRespondentModeChange={setSelectedMode}
              />
            )}

            <FormHeaderCard form={form} isLoading={false} isError={false} defaultExpanded />

            <InteractiveFieldsPreview
              key={`${effectiveMode}-${fieldsSignature}`}
              entityType="form"
              fields={activeFields}
            />
          </div>
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
