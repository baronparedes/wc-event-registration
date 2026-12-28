import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  errorResponse as sharedErrorResponse,
  successResponse as sharedSuccessResponse,
} from '@/shared/http.ts';
import { isSignedInMembersOnlyForm, resolveVerifiedMember } from '@/shared/memberAuth.ts';
import { z } from '@/shared/validation.ts';

const schema = z.object({});

export async function handleGetPublicForms(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'get-public-forms',
    method: 'POST',
    schema,
    publicRateLimit: { scope: 'ip', ...RATE_LIMIT_PRESETS.getPublicForms },
  });

  const corsHeaders = guard.corsHeaders;
  if (!guard.valid) return guard.response;

  const client = guard.client;

  const { data: forms, error } = await client
    .from('forms')
    .select(
      'id, slug, title, description, status, duplicate_policy, audience, submission_opens_at, submission_closes_at, metadata, created_at, updated_at',
    )
    .eq('status', 'published')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to fetch form listing:', error.message);
    return sharedErrorResponse(corsHeaders, 500, 'Failed to fetch form listing');
  }

  const allForms = forms ?? [];
  const hasSignedInOnlyForms = allForms.some((form) => isSignedInMembersOnlyForm(form));
  if (!hasSignedInOnlyForms) {
    return sharedSuccessResponse(corsHeaders, { forms: allForms });
  }

  const memberAuth = await resolveVerifiedMember(req, client);
  const visibleForms = memberAuth.isVerifiedMember
    ? allForms
    : allForms.filter((form) => !isSignedInMembersOnlyForm(form));

  return sharedSuccessResponse(corsHeaders, { forms: visibleForms });
}
