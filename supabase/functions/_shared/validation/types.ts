export type FunctionEnvironment = {
  supabaseUrl: string;
  supabaseServiceKey: string;
  cronRoleKey?: string;
  attendanceSyncKey?: string;
};

export interface FieldValidationError {
  fieldKey: string;
  message: string;
}

export interface EventFieldWithValidation {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  is_required: boolean;
  options: { label: string; value: string }[];
  validation_rules: object;
}

export interface StoredAnswerWithOptionValue {
  answer_text?: string | null;
  answer_json?: unknown;
}

export type CapacityConstrainedFieldType =
  | 'select'
  | 'radio'
  | 'multi_select'
  | 'multi_select_toggle';

export interface OptionCapacityContext {
  maxSlotsByOption: Record<string, number>;
  roleAllotmentsByOption: Record<string, Record<string, number>>;
  constrainedSelections: string[];
}

export interface FieldOptionCapacityWorkItem extends OptionCapacityContext {
  field: EventFieldWithValidation;
  fieldKey: string;
  slotConsumingSelectionsWithoutRole: string[];
}

export type OptionValueLabelEntry = {
  value: string;
  label: string;
};

export type FullCapacityValidationParams = {
  fieldKey: string;
  fieldLabel: string;
  optionValues: string[];
  options: OptionValueLabelEntry[];
  maxSlotsByOption: Record<string, number>;
  usageByOption: Record<string, number>;
};
