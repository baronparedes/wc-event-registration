import { z } from 'zod';

import {
  type ConnectedAppDbClient,
  authenticateAppKey,
  buildDeniedAccessResponse,
  checkPerAppKeyRateLimit,
  noStoreErrorResponse,
  noStoreJsonResponse,
  parseResolveAppAccessPayload,
  recordAppAccessEvent,
} from '../_shared/connectedApps.ts';
import { HTTP_STATUS, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';

const payloadSchema = z.object({
  auth_user_id: z.string().uuid('Invalid auth_user_id'),
});

export async function handleAppAccessCheck(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'app-access-check',
    method: 'POST',
    allowMissingOrigin: true,
    publicRateLimit: {
      scope: 'app-access-check',
      windowMs: RATE_LIMIT_PRESETS.appAccessCheck.windowMs,
      maxHits: RATE_LIMIT_PRESETS.appAccessCheck.maxHits,
    },
    schema: payloadSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client, data: payload, corsHeaders, requestId } = hook;
  const db = client as unknown as ConnectedAppDbClient;

  try {
    const authResult = await authenticateAppKey(db, req.headers.get('x-app-key'));
    if (!authResult.ok) {
      return noStoreErrorResponse(corsHeaders, HTTP_STATUS.unauthorized, 'unauthorized');
    }

    const keyRate = await checkPerAppKeyRateLimit(db, {
      scope: 'app-access-check',
      appSlug: authResult.app.slug,
      keyId: authResult.keyId,
      windowMs: RATE_LIMIT_PRESETS.appAccessCheck.windowMs,
      maxHits: RATE_LIMIT_PRESETS.appAccessCheck.maxHits,
    });

    if (!keyRate.allowed) {
      return noStoreErrorResponse(
        {
          ...corsHeaders,
          'Retry-After': String(keyRate.retryAfterSeconds),
        },
        HTTP_STATUS.tooManyRequests,
        'Rate limit exceeded',
      );
    }

    // Only answer for users already linked to this app (past code exchange exists).
    const { data: linkRow, error: linkError } = await db
      .from('app_user_links')
      .select('first_linked_at')
      .eq('app_slug', authResult.app.slug)
      .eq('auth_user_id', payload.auth_user_id)
      .maybeSingle();

    if (linkError) {
      console.error('[app-access-check] Failed to verify app user link:', linkError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to evaluate app access',
      );
    }

    if (!linkRow) {
      const denied = buildDeniedAccessResponse(
        authResult.app.slug,
        payload.auth_user_id,
        'not_granted',
      );
      await recordAppAccessEvent(db, {
        appSlug: authResult.app.slug,
        authUserId: payload.auth_user_id,
        userId: null,
        event: 'check',
        result: 'denied',
        reason: 'unlinked_user',
        requestId,
      });
      return noStoreJsonResponse(corsHeaders, denied);
    }

    const { data: resolvedRaw, error: resolveError } = await db.rpc('resolve_app_access', {
      p_auth_user_id: payload.auth_user_id,
      p_app_slug: authResult.app.slug,
    });

    if (resolveError) {
      console.error('[app-access-check] Failed to resolve access:', resolveError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to evaluate app access',
      );
    }

    const parsed = parseResolveAppAccessPayload(resolvedRaw);
    if (!parsed) {
      console.error('[app-access-check] Unexpected resolve_app_access payload shape');
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to evaluate app access',
      );
    }

    await recordAppAccessEvent(db, {
      appSlug: authResult.app.slug,
      authUserId: payload.auth_user_id,
      userId: parsed.userId,
      event: 'check',
      result: parsed.response.access.enabled ? 'allowed' : 'denied',
      reason: parsed.response.reason,
      requestId,
    });

    return noStoreJsonResponse(corsHeaders, parsed.response);
  } catch (error) {
    console.error('[app-access-check] Unexpected error:', error);
    return noStoreErrorResponse(
      corsHeaders,
      HTTP_STATUS.internalServerError,
      'Internal server error',
    );
  }
}
