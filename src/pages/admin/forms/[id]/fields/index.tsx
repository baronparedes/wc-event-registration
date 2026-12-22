import { useState } from 'react';

import { Eye } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import { EntityBlueprintAiModal } from '@/components/domain/ai-generator';
import { AdminPageShell } from '@/components/layout';
import { AiBrandIcon, AlertBanner, Button } from '@/components/ui';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import { useAdminFormQuery, useFormFieldsQuery } from '@/hooks/domain/forms';
import type { FormField } from '@/lib/domain/forms';
import { FormNavigationLinks } from '@/pages/admin/forms/components';

import { FormFieldEditPanel, FormFieldsList } from './components';

type PanelState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; field: FormField };

export function AdminFormFieldsPage() {
  const { id } = useParams<{ id: string }>();
  const { data: form, isLoading: formLoading } = useAdminFormQuery(id);
  const { data: fields, isLoading: fieldsLoading } = useFormFieldsQuery(id, true);
  const [panelState, setPanelState] = useState<PanelState>({ mode: 'closed' });
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  const isLoading = formLoading || fieldsLoading;
  const isDraft = form?.status === 'draft';
  const isPublished = form?.status === 'published';
  const panelField: FormField | null = panelState.mode === 'edit' ? panelState.field : null;

  function openCreate() {
    setPanelState({ mode: 'create' });
  }

  function openEdit(field: FormField) {
    setPanelState({ mode: 'edit', field });
  }

  function closePanel() {
    setPanelState({ mode: 'closed' });
  }

  const navLinks = id ? <FormNavigationLinks formId={id} currentSection="fields" /> : undefined;

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Forms', to: ROUTE_PATHS.adminForms },
          {
            label: form?.title ?? 'Form',
            to: id ? toRoute('adminFormDetail', { id }) : undefined,
          },
          { label: 'Form Fields' },
        ]}
        navLinks={navLinks}
        title="Manage Form Fields"
        description={form ? `Manage the form fields for ${form.title}` : 'Manage form fields'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {id && (
              <Button asChild variant="outline">
                <Link to={toRoute('adminFormPreview', { id })}>
                  <Eye className="mr-1.5 h-4 w-4" />
                  Preview
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAiModalOpen(true)}
              disabled={!isDraft}
              title={!isDraft ? 'Only draft forms can add new fields.' : undefined}
            >
              <AiBrandIcon className="mr-1.5 h-4 w-4 text-primary" />
              Add Questions with AI
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={openCreate}
              disabled={!isDraft}
              title={!isDraft ? 'Only draft forms can add new fields.' : undefined}
            >
              Add Field
            </Button>
          </div>
        }
      />

      {!isDraft && form && (
        <AlertBanner
          variant="info"
          title={isPublished ? 'Published form' : 'Archived form'}
          description={
            isPublished
              ? 'You can edit labels, audience, and display text. To change field types or options, archive this form and create a new one.'
              : 'Field edits are disabled on archived forms.'
          }
        />
      )}

      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading fields...">
        {!form ? (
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
          <>
            <FormFieldsList
              fields={fields ?? []}
              formId={id ?? ''}
              formStatus={form.status}
              onEdit={openEdit}
            />

            {panelState.mode !== 'closed' && id && (
              <FormFieldEditPanel
                formId={id}
                formStatus={form.status}
                field={panelField}
                existingFields={fields ?? []}
                onClose={closePanel}
              />
            )}

            {isAiModalOpen && id && (
              <EntityBlueprintAiModal
                isOpen={isAiModalOpen}
                onClose={() => setIsAiModalOpen(false)}
                domain="form"
                mode="append_fields"
                existingEntityId={id}
              />
            )}
          </>
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
