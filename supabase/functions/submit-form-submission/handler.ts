import { enqueueApprovalReviewEmail } from '../_shared/approvals.ts';
import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { getFormSubmissionWindowStatus } from '../_shared/formAvailability.ts';
import { isSignedInMembersOnlyForm, resolveVerifiedMember } from '../_shared/memberAuth.ts';
import { decodeMemberLookupToken } from '../_shared/memberLookupToken.ts';
import { resolveRoleEmails } from '../_shared/roleEmails.ts';
import {
  EventFieldWithValidation,
  FieldValidationError,
  parseRequestBody,
  validateFieldValue,
  z,
} from '../_shared/validation.ts';

const submitFormSubmissionRequestSchema = z.object({
  form_slug: z.string().trim().min(1, 'form_slug is required'),
  member_id: z.string().trim().optional(),
  public_registrant_info: z
    .object({
      first_name: z.string().trim().optional(),
      last_name: z.string().trim().optional(),
      email: z.string().trim().email().optional(),
      phone: z.string().trim().optional(),
    })
    .optional(),
  responses: z.record(z.string(), z.unknown()),
  idempotency_key: z.string().trim().min(1, 'idempotency_key is required'),
});

type SubmitFormSubmissionRequest = z.infer<typeof submitFormSubmissionRequestSchema>;

interface SubmitFormSubmissionSuccess {
  success: true;
  submission_id: string;
  status: 'submitted' | 'updated' | 'pending_approval';
  is_new: boolean;
  message: string;
}

interface SubmitFormSubmissionError {
  success: false;
  error: string;
  error_code?: string;
  errors?: FieldValidationError[];
}

interface FormFieldRow {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  field_applicability: string;
  is_required: boolean;
  options: unknown;
  validation_rules: unknown;
}

export async function handleSubmitFormSubmission(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'submit-form-submission',
    method: 'POST',
    publicRateLimit: {
      scope: 'submit-form-submission',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
    requireCaptcha: true,
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const parsedBody = await parseRequestBody(req, submitFormSubmissionRequestSchema);
    if (!parsedBody.success) {
      return new Response(
        JSON.stringify({
          success: false,
          error: parsedBody.error,
          detail: parsedBody.details,
          error_code: 'INVALID_REQUEST',
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const {
      form_slug,
      member_id,
      public_registrant_info,
      responses,
      idempotency_key,
    }: SubmitFormSubmissionRequest = parsedBody.data;

    const supabase = guard.client;

    // Step 1: Look up form by slug
    const { data: formData, error: formError } = await supabase
      .from('forms')
      .select(
        'id, title, duplicate_policy, audience, status, submission_opens_at, submission_closes_at, metadata',
      )
      .eq('slug', form_slug)
      .eq('status', 'published')
      .maybeSingle();

    if (formError) {
      console.error('Form lookup error:', formError);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Failed to process form submission',
          error_code: 'FORM_LOOKUP_FAILED',
        } as SubmitFormSubmissionError),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    if (!formData) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Form not found or not currently active',
          error_code: 'FORM_NOT_FOUND',
        } as SubmitFormSubmissionError),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const windowStatus = getFormSubmissionWindowStatus(formData);
    if (windowStatus !== 'open') {
      const isNotOpenYet = windowStatus === 'not_open_yet';
      return new Response(
        JSON.stringify({
          success: false,
          error: isNotOpenYet
            ? 'Submissions are not open yet for this form'
            : 'Submissions are closed for this form',
          error_code: isNotOpenYet ? 'SUBMISSION_NOT_OPEN' : 'SUBMISSION_CLOSED',
        } as SubmitFormSubmissionError),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Step 2: Handle Member lookup (and signed-in member lock if required)
    let userId: string | null = null;
    let userFullName: string | null = null;
    let userEmail: string | null = null;
    let effectiveMemberId = member_id;

    if (isSignedInMembersOnlyForm(formData)) {
      const memberAuth = await resolveVerifiedMember(req, supabase);
      if (!memberAuth.isVerifiedMember) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'You must be signed in as a verified member to submit this form',
            error_code: 'MEMBER_AUTH_REQUIRED',
          } as SubmitFormSubmissionError),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }

      if (public_registrant_info) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Public submissions are not allowed for this form',
            error_code: 'MEMBER_AUTH_REQUIRED',
          } as SubmitFormSubmissionError),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }

      if (effectiveMemberId) {
        let suppliedMemberId = effectiveMemberId;
        if (effectiveMemberId.startsWith('mlt2.')) {
          const decoded = await decodeMemberLookupToken(effectiveMemberId);
          if (decoded?.memberId) {
            suppliedMemberId = decoded.memberId;
          }
        }
        if (suppliedMemberId !== memberAuth.memberId) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'You can only submit this form using your own signed-in member profile',
              error_code: 'MEMBER_IDENTITY_MISMATCH',
            } as SubmitFormSubmissionError),
            {
              status: 403,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            },
          );
        }
      }

      effectiveMemberId = memberAuth.memberId;
    }

    if (effectiveMemberId) {
      let resolvedMemberId = effectiveMemberId;
      if (effectiveMemberId.startsWith('mlt2.')) {
        const decoded = await decodeMemberLookupToken(effectiveMemberId);
        if (decoded?.memberId) {
          resolvedMemberId = decoded.memberId;
        }
      }

      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, full_name, email')
        .eq('member_id', resolvedMemberId)
        .maybeSingle();

      if (userError || !userData) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Member not found',
            error_code: 'MEMBER_NOT_FOUND',
          } as SubmitFormSubmissionError),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
      userId = userData.id;
      userFullName = userData.full_name;
      userEmail = userData.email;
    }

    const formId = formData.id;
    const duplicatePolicy = formData.duplicate_policy;

    // Step 3: Fetch active form fields
    const { data: formFieldsData, error: fieldsError } = await supabase
      .from('form_fields')
      .select(
        'id, field_key, label, field_type, field_applicability, is_required, options, validation_rules',
      )
      .eq('form_id', formId)
      .eq('is_active', true);

    if (fieldsError) {
      console.error('Form fields lookup error:', fieldsError);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Failed to process form submission',
          error_code: 'FIELDS_LOOKUP_FAILED',
        } as SubmitFormSubmissionError),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const formFields: EventFieldWithValidation[] = (formFieldsData || []).map(
      (field: FormFieldRow) => ({
        id: field.id,
        field_key: field.field_key,
        label: field.label,
        field_type: field.field_type,
        is_required: field.is_required,
        options: Array.isArray(field.options) ? field.options : [],
        validation_rules: field.validation_rules || {},
      }),
    );

    // Step 4: Validate responses
    const fieldMap = new Map(formFields.map((f) => [f.field_key, f as EventFieldWithValidation]));
    const validationErrors: FieldValidationError[] = [];

    for (const [fieldKey, value] of Object.entries(responses)) {
      const field = fieldMap.get(fieldKey);
      if (!field) continue;

      const error = validateFieldValue(fieldKey, value, field);
      if (error) {
        validationErrors.push(error);
      }
    }

    for (const [fieldKey, field] of fieldMap) {
      if (field.is_required && !(fieldKey in responses)) {
        validationErrors.push({
          fieldKey,
          message: `${field.label} is required.`,
        });
      }
    }

    if (validationErrors.length > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Validation failed',
          error_code: 'VALIDATION_FAILED',
          errors: validationErrors,
        } as SubmitFormSubmissionError),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Duplicate policy precheck for members
    if (userId && duplicatePolicy === 'block') {
      const { data: existingSub } = await supabase
        .from('form_submissions')
        .select('id')
        .eq('form_id', formId)
        .eq('user_id', userId)
        .maybeSingle();

      if (existingSub) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'You have already submitted this form.',
            error_code: 'duplicate_blocked',
          } as SubmitFormSubmissionError),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
    }

    let submissionId: string | null = null;
    let status: 'submitted' | 'updated' = 'submitted';
    let isNew = true;

    // Check for existing submission under allow_update
    if (
      userId &&
      (duplicatePolicy === 'allow_update' || duplicatePolicy === 'allow_multiple_update')
    ) {
      const { data: existingSub } = await supabase
        .from('form_submissions')
        .select('id')
        .eq('form_id', formId)
        .eq('user_id', userId)
        .maybeSingle();

      if (existingSub) {
        submissionId = existingSub.id;
        status = 'updated';
        isNew = false;
        await supabase
          .from('form_submissions')
          .update({ submitted_at: new Date().toISOString() })
          .eq('id', submissionId);
      }
    }

    const approvalFields = formFields.filter((f) => f.field_type === 'required_approval');
    const formMeta = (formData.metadata ?? {}) as Record<string, unknown>;
    const requiresApproval = Boolean(formMeta.requires_approval || approvalFields.length > 0);
    const initialSubmissionStatus = requiresApproval ? 'pending_approval' : 'submitted';

    if (!submissionId) {
      const { data: newSub, error: createError } = await supabase
        .from('form_submissions')
        .insert({
          form_id: formId,
          user_id: userId,
          public_registrant_info: public_registrant_info || {},
          idempotency_key: idempotency_key,
          status: initialSubmissionStatus,
          source: userId ? 'member' : 'public',
        })
        .select('id')
        .single();

      if (createError || !newSub) {
        console.error('Form submission create error:', createError);
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Failed to record submission',
            error_code: 'SUBMISSION_CREATE_FAILED',
          } as SubmitFormSubmissionError),
          {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
      submissionId = newSub.id;
    } else {
      // Updating existing submission
      await supabase
        .from('form_submissions')
        .update({
          submitted_at: new Date().toISOString(),
          status: initialSubmissionStatus,
        })
        .eq('id', submissionId);

      // Cancel previous pending approval requests so new ones can be issued
      if (requiresApproval) {
        await supabase
          .from('approval_requests')
          .update({ status: 'cancelled' })
          .eq('entity_type', 'form_submission')
          .eq('entity_id', submissionId)
          .eq('status', 'pending');
      }
    }

    // Handle approval request creation if requires_approval is enabled (new and updated submissions)
    if (requiresApproval && submissionId) {
      const requesterName =
        userFullName ||
        [public_registrant_info?.first_name, public_registrant_info?.last_name]
          .filter(Boolean)
          .join(' ') ||
        'Public Registrant';
      const requesterEmail = userEmail || public_registrant_info?.email || null;

      let primaryApprovalId: string | null = null;
      const targets: Array<{
        approverType: 'user' | 'role';
        approverEmail: string | null;
        approverRole?: string | null;
        approverRoleLabel?: string | null;
        fieldKey?: string;
        formFieldId?: string;
        fieldLabel?: string;
      }> = [];

      if (approvalFields.length > 0) {
        const seenEmails = new Set<string>();
        const seenRoles = new Set<string>();
        for (const field of approvalFields) {
          const fieldRules = (field.validation_rules ?? {}) as Record<string, unknown>;
          const approverType = fieldRules.approver_type === 'role' ? 'role' : 'user';

          if (approverType === 'role') {
            const role =
              typeof fieldRules.approver_role === 'string' && fieldRules.approver_role.trim()
                ? fieldRules.approver_role.trim()
                : null;
            if (!role) continue;
            const normalizedRole = role.toLowerCase();
            if (seenRoles.has(normalizedRole)) continue;
            seenRoles.add(normalizedRole);

            const roleLabel =
              typeof fieldRules.approver_role_label === 'string' &&
              fieldRules.approver_role_label.trim()
                ? fieldRules.approver_role_label.trim()
                : role;

            targets.push({
              approverType: 'role',
              approverEmail: null,
              approverRole: role,
              approverRoleLabel: roleLabel,
              fieldKey: field.field_key,
              formFieldId: field.id,
              fieldLabel: field.label,
            });
            continue;
          }

          const email =
            typeof fieldRules.approver_email === 'string' && fieldRules.approver_email.trim()
              ? fieldRules.approver_email.trim().toLowerCase()
              : null;
          if (email) {
            if (seenEmails.has(email)) continue;
            seenEmails.add(email);
          }
          targets.push({
            approverType: 'user',
            approverEmail: email,
            fieldKey: field.field_key,
            formFieldId: field.id,
            fieldLabel: field.label,
          });
        }
      } else if (typeof formMeta.approver_email === 'string' && formMeta.approver_email.trim()) {
        targets.push({
          approverType: 'user',
          approverEmail: formMeta.approver_email.trim().toLowerCase(),
        });
      } else {
        targets.push({ approverType: 'user', approverEmail: null });
      }

      for (const target of targets) {
        const approvalTitle = target.fieldLabel
          ? `${formData.title || 'Form'} – ${target.fieldLabel}`
          : formData.title || 'Form Registration';
        const approvalSummary = target.fieldLabel
          ? `${target.fieldLabel} for ${formData.title || 'Form'} by ${requesterName}`
          : `Registration for ${formData.title || 'Form'} by ${requesterName}`;

        const { data: approvalRecord, error: approvalErr } = await supabase
          .from('approval_requests')
          .insert({
            entity_type: 'form_submission',
            entity_id: submissionId,
            status: 'pending',
            title: approvalTitle,
            summary: approvalSummary,
            requester_user_id: userId,
            requester_name: requesterName,
            requester_email: requesterEmail,
            assigned_to_email: target.approverEmail,
            assigned_to_role: target.approverRole ?? null,
            metadata: JSON.parse(
              JSON.stringify({
                form_slug,
                responses,
                form_field_id: target.formFieldId,
                field_key: target.fieldKey,
                field_label: target.fieldLabel,
                approver_type: target.approverType,
                ...(target.approverRole
                  ? {
                      approver_role: target.approverRole,
                      approver_role_label: target.approverRoleLabel ?? target.approverRole,
                    }
                  : {}),
              }),
            ),
          })
          .select('id, access_token')
          .single();

        if (approvalErr) {
          console.error('Failed to insert approval request:', approvalErr);
          continue;
        }

        if (approvalRecord) {
          if (!primaryApprovalId) {
            primaryApprovalId = approvalRecord.id;
          }

          let recipientEmails: string[] = [];
          if (target.approverType === 'role' && target.approverRole) {
            try {
              recipientEmails = await resolveRoleEmails(supabase, [target.approverRole]);
            } catch (roleErr) {
              console.error('Failed to resolve role emails for approval:', roleErr);
            }
          } else if (target.approverEmail) {
            recipientEmails = [target.approverEmail];
          }

          if (recipientEmails.length > 0) {
            const details = [
              { label: 'Form', value: formData.title || 'Form' },
              { label: 'Applicant', value: requesterName },
            ];
            if (target.fieldLabel) {
              details.push({ label: 'Approval Requirement', value: target.fieldLabel });
            }
            if (target.approverType === 'role' && target.approverRoleLabel) {
              details.push({ label: 'Designated Role', value: target.approverRoleLabel });
            }
            if (requesterEmail) {
              details.push({ label: 'Email', value: requesterEmail });
            }

            const emailDescription =
              target.approverType === 'role' && target.approverRoleLabel
                ? `A new form registration requires approval from anyone with the ${target.approverRoleLabel} role:`
                : 'A new form registration requires your review and approval:';

            const dispatchResults = await Promise.allSettled(
              recipientEmails.map((recipientEmail) =>
                enqueueApprovalReviewEmail(supabase, {
                  assignedToEmail: recipientEmail,
                  subjectTitle: `${formData.title || 'Form Submission'} - ${requesterName}`,
                  heading: 'Approval Required',
                  description: emailDescription,
                  details,
                  accessToken: approvalRecord.access_token,
                  approvalId: approvalRecord.id,
                }),
              ),
            );
            for (const result of dispatchResults) {
              if (result.status === 'rejected') {
                console.error('Failed to dispatch approval request email:', result.reason);
              }
            }
          }
        }
      }

      if (primaryApprovalId) {
        await supabase
          .from('form_submissions')
          .update({ approval_request_id: primaryApprovalId })
          .eq('id', submissionId);
      }
    }

    // Clear old answers if updating
    if (!isNew && submissionId) {
      await supabase.from('form_submission_answers').delete().eq('submission_id', submissionId);
    }

    // Insert answers
    const fieldIdMap = new Map(formFields.map((f) => [f.field_key, f.id]));
    const answersToInsert = Object.entries(responses)
      .map(([fieldKey, answer]) => {
        const fieldId = fieldIdMap.get(fieldKey);
        if (!fieldId) return null;
        return {
          submission_id: submissionId,
          form_field_id: fieldId,
          answer_text: typeof answer === 'string' ? answer : JSON.stringify(answer),
        };
      })
      .filter((a) => a !== null);

    if (answersToInsert.length > 0) {
      const { error: answersError } = await supabase
        .from('form_submission_answers')
        .insert(answersToInsert);

      if (answersError) {
        console.error('Answers insert error:', answersError);
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Failed to record form answers',
            error_code: 'ANSWERS_INSERT_FAILED',
          } as SubmitFormSubmissionError),
          {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
    }

    let successMessage = 'Form submission updated successfully';
    if (requiresApproval) {
      successMessage = 'Form submitted successfully and is pending approval';
    } else if (isNew) {
      successMessage = 'Form submitted successfully';
    }

    const finalStatus: 'submitted' | 'updated' | 'pending_approval' = requiresApproval
      ? 'pending_approval'
      : status;

    return new Response(
      JSON.stringify({
        success: true,
        submission_id: submissionId,
        status: finalStatus,
        is_new: isNew,
        message: successMessage,
      } as SubmitFormSubmissionSuccess),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Failed to process form submission',
        error_code: 'INTERNAL_ERROR',
      } as SubmitFormSubmissionError),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
}
