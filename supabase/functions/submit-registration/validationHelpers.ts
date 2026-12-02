import {
  type EventFieldWithValidation,
  type FieldValidationError,
  buildFieldOptionCapacityWorkItems,
  buildFullCapacityValidationErrors,
  createOptionUsageCounter,
  extractSelectedOptionValuesFromStoredAnswer,
  incrementOptionUsageFromSelection,
  isFieldVisible,
  normalizePrimaryRoleValue,
  validateFieldValue,
} from '@/shared/validation.ts';

import {
  type CorsHeaders,
  type EdgeSupabaseClient,
  type RegistrationAnswerRow,
  type UserRoleRow,
  jsonResponse,
} from './types.ts';

export function extractMemberRole(role: string | null): string | null {
  return normalizePrimaryRoleValue(role);
}

export function validateMemberResponses(
  eventFields: EventFieldWithValidation[],
  responses: Record<string, unknown>,
): FieldValidationError[] {
  const fieldMap = new Map(eventFields.map((f) => [f.field_key, f]));
  const validationErrors: FieldValidationError[] = [];

  for (const [fieldKey, value] of Object.entries(responses)) {
    const field = fieldMap.get(fieldKey);
    if (!field) {
      // Unknown field in responses - skip (could be old data)
      continue;
    }

    if (!isFieldVisible(field, eventFields, responses)) {
      continue;
    }

    const error = validateFieldValue(fieldKey, value, field, eventFields, responses);
    if (error) {
      validationErrors.push(error);
    }
  }

  // Check for missing required fields
  for (const [fieldKey, field] of fieldMap) {
    if (
      field.is_required &&
      isFieldVisible(field, eventFields, responses) &&
      !(fieldKey in responses)
    ) {
      validationErrors.push({
        fieldKey,
        message: `${field.label} is required.`,
      });
    }
  }

  return validationErrors;
}

type CapacityValidationResult =
  | { ok: true; errors: FieldValidationError[] }
  | { ok: false; response: Response };

export async function validateMemberOptionCapacities(params: {
  supabase: EdgeSupabaseClient;
  eventFields: EventFieldWithValidation[];
  responses: Record<string, unknown>;
  isNew: boolean;
  registrationId: string;
  memberRole: string | null;
  corsHeaders: CorsHeaders;
}): Promise<CapacityValidationResult> {
  const { supabase, eventFields, responses, isNew, registrationId, memberRole, corsHeaders } =
    params;

  const fieldMap = new Map(eventFields.map((f) => [f.field_key, f]));
  const capacityWorkItems = buildFieldOptionCapacityWorkItems(
    Array.from(fieldMap.values()),
    responses,
  );
  const validationErrors: FieldValidationError[] = [];

  for (const workItem of capacityWorkItems) {
    const { field, fieldKey, maxSlotsByOption, roleAllotmentsByOption, constrainedSelections } =
      workItem;

    let answerQuery = supabase
      .from('registration_answers')
      .select('answer_text, registration_id, registrations!inner(status,user_id)')
      .eq('event_field_id', field.id)
      .neq('registrations.status', 'cancelled');

    if (!isNew) {
      answerQuery = answerQuery.neq('registration_id', registrationId);
    }

    const { data: existingAnswers, error: slotLookupError } =
      await answerQuery.returns<RegistrationAnswerRow[]>();

    if (slotLookupError) {
      console.error('Slot capacity lookup error:', slotLookupError);
      return {
        ok: false,
        response: jsonResponse(
          {
            success: false,
            error: 'Failed to process registration',
            error_code: 'SLOT_LOOKUP_FAILED',
          },
          500,
          corsHeaders,
        ),
      };
    }

    const registrationUserIds = Array.from(
      new Set(
        (existingAnswers ?? [])
          .map((answer) => answer.registrations?.user_id)
          .filter((userId): userId is string => Boolean(userId)),
      ),
    );

    const userRoleMap = new Map<string, string | null>();
    if (registrationUserIds.length > 0) {
      const { data: usersWithRole, error: roleLookupError } = await supabase
        .from('users')
        .select('id, role')
        .in('id', registrationUserIds)
        .returns<UserRoleRow[]>();

      if (roleLookupError) {
        console.error('Role lookup error during slot validation:', roleLookupError);
        return {
          ok: false,
          response: jsonResponse(
            {
              success: false,
              error: 'Failed to process registration',
              error_code: 'ROLE_LOOKUP_FAILED',
            },
            500,
            corsHeaders,
          ),
        };
      }

      for (const user of usersWithRole ?? []) {
        userRoleMap.set(user.id, extractMemberRole(user.role));
      }
    }

    const usageByOption = createOptionUsageCounter(constrainedSelections);
    const usageByOptionAndRole = constrainedSelections.reduce<
      Record<string, Record<string, number>>
    >((acc, option) => {
      acc[option] = {};
      return acc;
    }, {});

    for (const answer of existingAnswers ?? []) {
      const usedOptions = extractSelectedOptionValuesFromStoredAnswer(field.field_type, {
        answer_text: answer.answer_text,
      });

      for (const option of constrainedSelections) {
        if (usedOptions.includes(option)) {
          const roleAllotmentsForOption = roleAllotmentsByOption[option] ?? {};
          const hasRoleAllotments = Object.keys(roleAllotmentsForOption).length > 0;
          const wildcardCap = roleAllotmentsForOption['*'];

          if (!hasRoleAllotments) {
            // Max-slots-only mode: each registration consumes one slot.
            incrementOptionUsageFromSelection(usageByOption, [option], usedOptions);
            continue;
          }

          if (typeof wildcardCap === 'number') {
            incrementOptionUsageFromSelection(usageByOption, [option], usedOptions);
            const perRoleUsage = usageByOptionAndRole[option] ?? {};
            perRoleUsage['*'] = (perRoleUsage['*'] ?? 0) + 1;
            usageByOptionAndRole[option] = perRoleUsage;
            continue;
          }

          const answerUserId = answer.registrations?.user_id;
          const existingRole = answerUserId ? userRoleMap.get(answerUserId) : null;

          if (!existingRole || roleAllotmentsForOption[existingRole] === undefined) {
            // Roles not found in configured allotments do not consume slots.
            continue;
          }

          incrementOptionUsageFromSelection(usageByOption, [option], usedOptions);
          const perRoleUsage = usageByOptionAndRole[option] ?? {};
          perRoleUsage[existingRole] = (perRoleUsage[existingRole] ?? 0) + 1;
          usageByOptionAndRole[option] = perRoleUsage;
        }
      }
    }

    const optionsEligibleForGlobalCap: string[] = [];

    for (const option of constrainedSelections) {
      const roleAllotmentsForOption = roleAllotmentsByOption[option] ?? {};
      const hasRoleAllotments = Object.keys(roleAllotmentsForOption).length > 0;
      const wildcardCap = roleAllotmentsForOption['*'];
      const roleCapForMember = memberRole ? roleAllotmentsForOption[memberRole] : undefined;

      if (hasRoleAllotments) {
        if (typeof wildcardCap === 'number') {
          const usedWildcardSlots = usageByOptionAndRole[option]?.['*'] ?? 0;
          if (usedWildcardSlots >= wildcardCap) {
            const optionLabel =
              field.options.find((entry) => entry.value === option)?.label ?? option;
            validationErrors.push({
              fieldKey,
              message: `${field.label} option "${optionLabel}" already reached the allotted slots for all roles.`,
            });
          }

          continue;
        }

        // Unconfigured roles do not consume slots and are not blocked by slot caps.
        if (roleCapForMember === undefined) {
          continue;
        }

        const usedSlotsForRole = memberRole ? (usageByOptionAndRole[option]?.[memberRole] ?? 0) : 0;

        if (typeof roleCapForMember === 'number' && usedSlotsForRole >= roleCapForMember) {
          const optionLabel =
            field.options.find((entry) => entry.value === option)?.label ?? option;
          validationErrors.push({
            fieldKey,
            message: `${field.label} option "${optionLabel}" already reached the allotted slots for role "${memberRole}".`,
          });
          continue;
        }
      }

      optionsEligibleForGlobalCap.push(option);
    }

    validationErrors.push(
      ...buildFullCapacityValidationErrors({
        fieldKey,
        fieldLabel: field.label,
        optionValues: optionsEligibleForGlobalCap,
        options: field.options,
        maxSlotsByOption,
        usageByOption,
      }),
    );
  }

  return { ok: true, errors: validationErrors };
}
