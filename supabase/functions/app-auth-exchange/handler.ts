import { z } from 'zod';

import {
  type ConnectedAppDbClient,
  authenticateAppKey,
  checkPerAppKeyRateLimit,
  noStoreErrorResponse,
  noStoreJsonResponse,
  parseResolveAppAccessPayload,
  recordAppAccessEvent,
  sha256Hex,
} from '../_shared/connectedApps.ts';
import { HTTP_STATUS, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';

const payloadSchema = z.object({
  code: z.string().trim().min(16, 'Invalid authorization code').max(256),
  redirect_uri: z.string().trim().url('Invalid redirect_uri'),
});

export async function handleAppAuthExchange(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'app-auth-exchange',
    method: 'POST',
    allowMissingOrigin: true,
    publicRateLimit: {
      scope: 'app-auth-exchange',
      windowMs: RATE_LIMIT_PRESETS.appAuthExchange.windowMs,
      maxHits: RATE_LIMIT_PRESETS.appAuthExchange.maxHits,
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
      scope: 'app-auth-exchange',
      appSlug: authResult.app.slug,
      keyId: authResult.keyId,
      windowMs: RATE_LIMIT_PRESETS.appAuthExchange.windowMs,
      maxHits: RATE_LIMIT_PRESETS.appAuthExchange.maxHits,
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

    const codeHash = await sha256Hex(payload.code);
    const { data: consumedAuthUserId, error: consumeError } = await db.rpc(
      'consume_app_auth_code',
      {
        p_code_hash: codeHash,
        p_app_slug: authResult.app.slug,
        p_redirect_uri: payload.redirect_uri,
      },
    );

    if (consumeError) {
      console.error('[app-auth-exchange] Failed to consume auth code:', consumeError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to exchange authorization code',
      );
    }

    if (typeof consumedAuthUserId !== 'string' || !consumedAuthUserId) {
      await recordAppAccessEvent(db, {
        appSlug: authResult.app.slug,
        authUserId: null,
        userId: null,
        event: 'exchange',
        result: 'denied',
        reason: 'invalid_code',
        requestId,
      });
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.unauthorized,
        'Invalid, expired, or already used authorization code',
      );
    }

    const { data: resolvedRaw, error: resolveError } = await db.rpc('resolve_app_access', {
      p_auth_user_id: consumedAuthUserId,
      p_app_slug: authResult.app.slug,
    });

    if (resolveError) {
      console.error('[app-auth-exchange] Failed to resolve access:', resolveError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to evaluate app access',
      );
    }

    const parsed = parseResolveAppAccessPayload(resolvedRaw);
    if (!parsed) {
      console.error('[app-auth-exchange] Unexpected resolve_app_access payload shape');
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to evaluate app access',
      );
    }

    await recordAppAccessEvent(db, {
      appSlug: authResult.app.slug,
      authUserId: consumedAuthUserId,
      userId: parsed.userId,
      event: 'exchange',
      result: parsed.response.access.enabled ? 'allowed' : 'denied',
      reason: parsed.response.reason,
      requestId,
    });

    return noStoreJsonResponse(corsHeaders, parsed.response);
  } catch (error) {
    console.error('[app-auth-exchange] Unexpected error:', error);
    return noStoreErrorResponse(
      corsHeaders,
      HTTP_STATUS.internalServerError,
      'Internal server error',
    );
  }
}
