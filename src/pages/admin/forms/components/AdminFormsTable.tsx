import { ClipboardList, Copy, Eye, FormInput, Settings } from 'lucide-react';

import { ActionButton, ActionLink } from '@/components/ui/ActionLink';
import {
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui/ListTable';
import { toRoute } from '@/config/constants';
import type { AdminForm } from '@/lib/domain/forms';
import { formatDateOnly } from '@/lib/infrastructure';

import { FormDuplicatePolicyLabel } from './FormDuplicatePolicyLabel';
import { FormStatusBadge } from './FormStatusBadge';

type AdminFormsTableProps = {
  forms: AdminForm[];
  canWrite: boolean;
  canRead: boolean;
  onFormSelect: (formId: string) => void;
  onDuplicateClick?: (form: AdminForm) => void;
};

function formatSubmissionWindowSummary(form: AdminForm): string {
  const opensAt = form.submission_opens_at ?? null;
  const closesAt = form.submission_closes_at ?? null;
  if (!opensAt && !closesAt) return 'Always open';
  if (opensAt && closesAt) {
    return `${formatDateOnly(opensAt)} – ${formatDateOnly(closesAt)}`;
  }
  if (opensAt) {
    return `Opens ${formatDateOnly(opensAt)}`;
  }
  return `Closes ${formatDateOnly(closesAt)}`;
}

export function AdminFormsTable({
  forms,
  canWrite,
  canRead,
  onFormSelect,
  onDuplicateClick,
}: AdminFormsTableProps) {
  return (
    <div>
      <ListTable>
        <ListTableHead>
          <ListTableHeaderRow>
            <ListTableHeaderCell className="px-6">Form Title</ListTableHeaderCell>
            <ListTableHeaderCell>Audience</ListTableHeaderCell>
            <ListTableHeaderCell>Submission Window</ListTableHeaderCell>
            <ListTableHeaderCell>Duplicate Policy</ListTableHeaderCell>
            <ListTableHeaderCell>Status</ListTableHeaderCell>
            <ListTableHeaderCell>Created</ListTableHeaderCell>
            <ListTableHeaderCell>Actions</ListTableHeaderCell>
          </ListTableHeaderRow>
        </ListTableHead>
        <ListTableBody>
          {forms.map((form) => (
            <ListTableRow
              key={form.id}
              className={canWrite ? 'cursor-pointer' : undefined}
              onClick={canWrite ? () => onFormSelect(form.id) : undefined}
            >
              <ListTableCell className="px-6">
                <p className="font-medium text-text">{form.title}</p>
                <p className="mt-0.5 text-xs text-muted">{form.slug}</p>
              </ListTableCell>
              <ListTableCell>
                <span className="text-sm text-text capitalize">
                  {form.audience === 'signed_in_members'
                    ? 'Signed-in Members Only'
                    : form.audience.replace(/_/g, ' ')}
                </span>
              </ListTableCell>
              <ListTableCell>
                <span className="text-sm text-text">{formatSubmissionWindowSummary(form)}</span>
              </ListTableCell>
              <ListTableCell>
                <FormDuplicatePolicyLabel policy={form.duplicate_policy} />
              </ListTableCell>
              <ListTableCell>
                <FormStatusBadge status={form.status} />
              </ListTableCell>
              <ListTableCell>
                <span className="text-sm text-text">{formatDateOnly(form.created_at)}</span>
              </ListTableCell>
              <ListTableCell onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-3">
                  {canWrite && (
                    <ActionLink
                      to={toRoute('adminFormDetail', { id: form.id })}
                      title="Edit Form"
                      aria-label={`Edit ${form.title}`}
                    >
                      <Settings className="h-5 w-5" />
                    </ActionLink>
                  )}
                  {canWrite && onDuplicateClick && (
                    <ActionButton
                      title="Duplicate"
                      aria-label={`Duplicate ${form.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateClick(form);
                      }}
                    >
                      <Copy className="h-5 w-5" />
                    </ActionButton>
                  )}
                  {canWrite && (
                    <ActionLink
                      to={toRoute('adminFormFields', { id: form.id })}
                      title="Form Fields"
                      aria-label={`Fields for ${form.title}`}
                    >
                      <FormInput className="h-5 w-5" />
                    </ActionLink>
                  )}
                  {canRead && (
                    <ActionLink
                      to={toRoute('adminFormPreview', { id: form.id })}
                      title="Preview Form"
                      aria-label={`Preview ${form.title}`}
                    >
                      <Eye className="h-5 w-5" />
                    </ActionLink>
                  )}
                  {canRead && (
                    <ActionLink
                      to={toRoute('adminFormSubmissions', { id: form.id })}
                      title="Submissions"
                      aria-label={`Submissions for ${form.title}`}
                    >
                      <ClipboardList className="h-5 w-5" />
                    </ActionLink>
                  )}
                </div>
              </ListTableCell>
            </ListTableRow>
          ))}
        </ListTableBody>
      </ListTable>
    </div>
  );
}
