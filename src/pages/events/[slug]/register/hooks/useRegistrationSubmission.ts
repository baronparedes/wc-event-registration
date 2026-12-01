import { useCallback, useState } from 'react';

import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { FORM_MESSAGES, TOAST_MESSAGES } from '@/config/constants';
import type { useSubmitRegistrationMutation } from '@/hooks/domain/registrations';
import {
  type DynamicFieldResponseValues,
  type PublicEventField,
  buildDynamicFieldResponseSchema,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/event-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';
import { logger, parseErrorToJsonOrString } from '@/lib/infrastructure';

export interface UseRegistrationSubmissionParams {
  slug: string | undefined;
  isEventAvailable: boolean;
  hasMatchedMember: boolean;
  verifiedMemberCredential: string | null;
  activeFields: PublicEventField[];
  uniqueComponentFieldKeys: string[];
  dynamicForm: UseFormReturn<DynamicFieldResponseValues>;
  submitMutation: ReturnType<typeof useSubmitRegistrationMutation>;
  onSubmissionSuccess: () => void;
}

export function useRegistrationSubmission({
  slug,
  isEventAvailable,
  hasMatchedMember,
  verifiedMemberCredential,
  activeFields,
  uniqueComponentFieldKeys,
  dynamicForm,
  submitMutation,
  onSubmissionSuccess,
}: UseRegistrationSubmissionParams) {
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const [isRegistrationConfirmed, setIsRegistrationConfirmed] = useState(false);

  const resetSubmissionState = useCallback(() => {
    setSubmitErrorMessage(null);
    setSubmitSuccessMessage(null);
    setIsRegistrationConfirmed(false);
  }, []);

  const handleSubmitRegistration = useCallback(
    async (values: DynamicFieldResponseValues) => {
      resetSubmissionState();
      dynamicForm.clearErrors();

      const visibleFields = activeFields.filter((field) =>
        isFieldVisible(field, activeFields, values),
      );
      const visibleSchema = buildDynamicFieldResponseSchema(visibleFields);

      const parsed = visibleSchema.safeParse(values);
      if (!parsed.success) {
        logger.warn('Form validation failed:', parsed.error.issues);
        parsed.error.issues.forEach((issue: z.ZodIssue) => {
          const key = issue.path[0];
          if (typeof key === 'string') {
            dynamicForm.setError(key, {
              message: issue.message,
              type: 'manual',
            });
          }
        });
        return;
      }

      if (!slug) {
        setSubmitErrorMessage(FORM_MESSAGES.eventSlugMissing);
        logger.error('Event slug is missing');
        return;
      }

      if (!hasMatchedMember || !verifiedMemberCredential) {
        setSubmitErrorMessage(FORM_MESSAGES.memberLookupRequired);
        logger.error('Member lookup missing at submission time');
        return;
      }

      if (!isEventAvailable) {
        setSubmitErrorMessage(FORM_MESSAGES.eventNotAvailable);
        logger.error('Event not available');
        return;
      }

      const cleanedResponses = filterVisibleFieldValues(activeFields, parsed.data);
      const idempotencyKey = crypto.randomUUID();

      logger.info('Submitting registration:', {
        event_slug: slug,
        member_credential: verifiedMemberCredential,
        idempotency_key: idempotencyKey,
      });

      const result = await submitMutation.mutateAsync({
        event_slug: slug,
        member_token: verifiedMemberCredential,
        responses: cleanedResponses,
        idempotency_key: idempotencyKey,
      });

      if (!result.success) {
        logger.error('Registration submission failed:', result);
        if (result.error_code === 'VALIDATION_FAILED' && Array.isArray(result.errors)) {
          result.errors.forEach((error) => {
            dynamicForm.setError(error.fieldKey, {
              type: 'manual',
              message: error.message,
            });
          });

          setSubmitErrorMessage('Some answers need attention. Please review highlighted fields.');
          toast.error('Some answers need attention. Please review highlighted fields.');
          return;
        }

        if (result.error_code === 'duplicate_blocked') {
          setSubmitErrorMessage('You have already registered for this event.');
          toast.error(TOAST_MESSAGES.registration.alreadyRegistered);
        } else if (result.error_code === 'duplicate_compound_key') {
          uniqueComponentFieldKeys.forEach((fieldKey) => {
            dynamicForm.setError(fieldKey, {
              type: 'manual',
              message: 'A registration with the same unique field values already exists.',
            });
          });

          setSubmitErrorMessage('A registration with the same unique field values already exists.');
          toast.error('A registration with the same unique field values already exists.');
        } else {
          const parsedError = parseErrorToJsonOrString(
            result.error || TOAST_MESSAGES.registration.submitFailed,
          );
          setSubmitErrorMessage(parsedError);
          toast.error(parsedError);
        }
        return;
      }

      setSubmitSuccessMessage(`Registration submitted successfully. ID: ${result.registration_id}`);
      setIsRegistrationConfirmed(true);
      toast.success(TOAST_MESSAGES.registration.submitted);
      logger.info('Registration submission successful:', result);
      dynamicForm.reset(createDynamicFieldDefaultValues(activeFields));
      onSubmissionSuccess();
    },
    [
      resetSubmissionState,
      dynamicForm,
      activeFields,
      slug,
      hasMatchedMember,
      verifiedMemberCredential,
      isEventAvailable,
      submitMutation,
      uniqueComponentFieldKeys,
      onSubmissionSuccess,
    ],
  );

  return {
    submitErrorMessage,
    submitSuccessMessage,
    isRegistrationConfirmed,
    resetSubmissionState,
    handleSubmitRegistration,
  };
}
