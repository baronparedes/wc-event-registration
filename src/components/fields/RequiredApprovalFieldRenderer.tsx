import { useEffect } from 'react';

import { ShieldCheck } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import type { DynamicFieldLike } from '@/lib/domain/dynamic-fields';
import type { DynamicFieldResponseValues } from '@/lib/domain/event-fields';

type RequiredApprovalFieldRendererProps = {
  field: DynamicFieldLike;
  dynamicForm: UseFormReturn<DynamicFieldResponseValues>;
};

export function RequiredApprovalFieldRenderer({
  field,
  dynamicForm,
}: RequiredApprovalFieldRendererProps) {
  const rules = (field.validation_rules ?? {}) as Record<string, unknown>;
  const approverType = rules.approver_type === 'role' ? 'role' : 'user';
  const approverName = typeof rules.approver_name === 'string' ? rules.approver_name : null;
  let approverRoleLabel: string | null = null;
  if (typeof rules.approver_role_label === 'string' && rules.approver_role_label.trim()) {
    approverRoleLabel = rules.approver_role_label.trim();
  } else if (typeof rules.approver_role === 'string' && rules.approver_role.trim()) {
    approverRoleLabel = rules.approver_role.trim();
  }

  useEffect(() => {
    // Ensure the response value has a valid default placeholder indicating pending approval
    const currentValue = dynamicForm.getValues(field.field_key);
    if (!currentValue) {
      dynamicForm.setValue(field.field_key, 'pending_approval', {
        shouldDirty: false,
        shouldValidate: true,
      });
    }
  }, [dynamicForm, field.field_key]);

  return (
    <div
      className="flex items-start gap-3.5 rounded-lg border border-amber-300 bg-amber-50/80 p-4 text-amber-950 transition-colors dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
      role="status"
      aria-label="Approval Notice"
    >
      <input type="hidden" {...dynamicForm.register(field.field_key)} value="pending_approval" />
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1 text-sm">
        <p className="font-semibold text-amber-950 dark:text-amber-100">
          {field.label || 'Approval Required'}
        </p>
        <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed text-xs sm:text-sm">
          {field.help_text ||
            'Submissions for this form require administrator review before they are finalized. You will be notified once your submission is reviewed.'}
        </p>
        {approverType === 'role' && approverRoleLabel ? (
          <p className="pt-1 text-xs font-medium text-amber-950 dark:text-amber-100">
            Designated Role: <span className="font-semibold">{approverRoleLabel}</span>{' '}
            <span className="font-normal text-amber-900/80 dark:text-amber-200/80">
              (Any member with this role)
            </span>
          </p>
        ) : (
          approverName && (
            <p className="pt-1 text-xs font-medium text-amber-950 dark:text-amber-100">
              Designated Reviewer: <span className="font-semibold">{approverName}</span>
            </p>
          )
        )}
      </div>
    </div>
  );
}
