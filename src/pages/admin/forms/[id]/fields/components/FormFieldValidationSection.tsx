import type { UseFormRegister } from 'react-hook-form';

import { DynamicFieldValidationRulesSection } from '@/components/ui/DynamicFieldValidationRulesSection';
import type { ApproverTargetType } from '@/lib/domain/approvals';
import type { ApproverUserItem } from '@/lib/domain/auth';
import type { FormFieldFormValues } from '@/lib/domain/forms';

type FormFieldValidationSectionProps = {
  showTextValidation: boolean;
  showNumberValidation: boolean;
  showRatingValidation: boolean;
  showMultiSelectValidation: boolean;
  showDateValidation: boolean;
  showApprovalValidation?: boolean;
  approverEmail?: string;
  approverName?: string;
  onApproverChange?: (approver: ApproverUserItem | null) => void;
  disabledApproverEmails?: string[];
  approverError?: string;
  approverType?: ApproverTargetType;
  onApproverTypeChange?: (type: ApproverTargetType) => void;
  approverRole?: string;
  onApproverRoleChange?: (role: string, label: string) => void;
  disabledApproverRoles?: string[];
  approverRoleError?: string;
  disabled?: boolean;
  register: UseFormRegister<FormFieldFormValues>;
};

/** Section for validation rule inputs (text, number, rating, date, multi-select, approval). */
export function FormFieldValidationSection({
  showTextValidation,
  showNumberValidation,
  showRatingValidation,
  showMultiSelectValidation,
  showDateValidation,
  showApprovalValidation,
  approverEmail,
  approverName,
  onApproverChange,
  disabledApproverEmails,
  approverError,
  approverType,
  onApproverTypeChange,
  approverRole,
  onApproverRoleChange,
  disabledApproverRoles,
  approverRoleError,
  disabled = false,
  register,
}: FormFieldValidationSectionProps) {
  return (
    <DynamicFieldValidationRulesSection
      showTextValidation={showTextValidation}
      showNumberValidation={showNumberValidation}
      showRatingValidation={showRatingValidation}
      showMultiSelectValidation={showMultiSelectValidation}
      showDateValidation={showDateValidation}
      showApprovalValidation={showApprovalValidation}
      approverEmail={approverEmail}
      approverName={approverName}
      onApproverChange={onApproverChange}
      disabledApproverEmails={disabledApproverEmails}
      approverError={approverError}
      allowMemberApprovers
      allowRoleApprovers
      approverType={approverType}
      onApproverTypeChange={onApproverTypeChange}
      approverRole={approverRole}
      onApproverRoleChange={onApproverRoleChange}
      disabledApproverRoles={disabledApproverRoles}
      approverRoleError={approverRoleError}
      disabled={disabled}
      register={register}
    />
  );
}
