import { z } from 'zod';

import {
  CONNECTED_APP_CONTRACT_VERSION,
  type ConnectedAppDbClient,
  type ConnectedAppRow,
  generateOneTimeAuthCode,
  isValidRedirectUri,
  noStoreErrorResponse,
  noStoreJsonResponse,
  recordAppAccessEvent,
  sha256Hex,
} from '../_shared/connectedApps.ts';
import { HTTP_STATUS, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';

const payloadSchema = z.object({
  app_slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/, 'Invalid app slug'),
  redirect_uri: z.string().trim().url('Invalid redirect_uri'),
  action: z.enum(['inspect', 'connect', 'issue']).optional().default('issue'),
});

const CODE_TTL_SECONDS = 60;

export async function handleIssueAppAuthCode(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'issue-app-auth-code',
    method: 'POST',
    requireAuth: true,
    publicRateLimit: {
      scope: 'issue-app-auth-code',
      windowMs: RATE_LIMIT_PRESETS.issueAppAuthCode.windowMs,
      maxHits: RATE_LIMIT_PRESETS.issueAppAuthCode.maxHits,
    },
    schema: payloadSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client, data: payload, userId, corsHeaders, requestId } = hook;
  if (!userId) {
    return noStoreErrorResponse(corsHeaders, HTTP_STATUS.unauthorized, 'Authentication required');
  }

  const db = client as unknown as ConnectedAppDbClient;

  try {
    const { data: appData, error: appError } = await db
      .from('connected_apps')
      .select('*')
      .eq('slug', payload.app_slug)
      .maybeSingle();

    if (appError) {
      console.error('[issue-app-auth-code] Failed to load connected app:', appError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to validate connected app',
      );
    }

    const app = appData as ConnectedAppRow | null;
    if (!app || !app.is_active) {
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.badRequest,
        'Connected app is invalid or disabled',
      );
    }

    if (!isValidRedirectUri(payload.redirect_uri, app.redirect_urls ?? [])) {
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.badRequest,
        'Redirect URI is not registered for this app',
      );
    }

    if (payload.action === 'inspect' || payload.action === 'connect') {
      const { data: existingLink } = await db
        .from('app_user_links')
        .select('first_linked_at')
        .eq('app_slug', app.slug)
        .eq('auth_user_id', userId)
        .maybeSingle();

      const alreadyLinked = Boolean(existingLink);

      // For 'inspect', or for 'connect' when the user hasn't linked yet, return metadata for consent UI.
      if (payload.action === 'inspect' || !alreadyLinked) {
        return noStoreJsonResponse(corsHeaders, {
          success: true,
          version: CONNECTED_APP_CONTRACT_VERSION,
          app: {
            slug: app.slug,
            name: app.name,
            description: app.description,
            icon_url: app.icon_url,
          },
          already_linked: alreadyLinked,
        });
      }
      // Otherwise (action === 'connect' && alreadyLinked): fall through to issue code immediately (silent SSO pass-through).
    }

    // Bind users.auth_user_id on first verified sign-in (idempotent, non-fatal if no match)
    const { data: linkedUserId } = await db.rpc('link_member_auth_user', {
      p_auth_user_id: userId,
    });

    const rawCode = generateOneTimeAuthCode();
    const codeHash = await sha256Hex(rawCode);
    const expiresAt = new Date(Date.now() + CODE_TTL_SECONDS * 1000).toISOString();

    const { error: insertError } = await db.from('app_auth_codes').insert({
      code_hash: codeHash,
      app_slug: app.slug,
      auth_user_id: userId,
      redirect_uri: payload.redirect_uri,
      expires_at: expiresAt,
    });

    if (insertError) {
      console.error('[issue-app-auth-code] Failed to store auth code:', insertError);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to issue authorization code',
      );
    }

    await recordAppAccessEvent(db, {
      appSlug: app.slug,
      authUserId: userId,
      userId: typeof linkedUserId === 'string' ? linkedUserId : null,
      event: 'code_issued',
      result: 'issued',
      requestId,
    });

    return noStoreJsonResponse(corsHeaders, {
      success: true,
      version: CONNECTED_APP_CONTRACT_VERSION,
      app: {
        slug: app.slug,
        name: app.name,
        description: app.description,
        icon_url: app.icon_url,
      },
      already_linked: payload.action === 'connect',
      code: rawCode,
      expires_in_seconds: CODE_TTL_SECONDS,
    });
  } catch (error) {
    console.error('[issue-app-auth-code] Unexpected error:', error);
    return noStoreErrorResponse(
      corsHeaders,
      HTTP_STATUS.internalServerError,
      'Internal server error',
    );
  }
}
