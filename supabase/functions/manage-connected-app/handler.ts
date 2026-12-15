import { z } from 'zod';

import {
  type ConnectedAppKeyRow,
  type ConnectedAppRow,
  generateConnectedAppKey,
  noStoreErrorResponse,
  noStoreJsonResponse,
  sha256Hex,
} from '../_shared/connectedApps.ts';
import { HTTP_STATUS, POSTGRES_ERROR_CODES, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import type { Database } from '../_shared/database.types.ts';
import { useEdgeHook } from '../_shared/edge.ts';

const slugSchema = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
    'Slug must be 3-64 lowercase alphanumeric or hyphens',
  );

const optionalUrlSchema = z.string().trim().url().nullable().optional();

const createAppSchema = z.object({
  action: z.literal('create'),
  slug: slugSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().default(''),
  icon_url: optionalUrlSchema,
  launch_url: optionalUrlSchema,
  redirect_urls: z.array(z.string().trim().url()).optional().default([]),
  allowed_roles: z.array(z.string().trim().min(1).max(64)).optional().default([]),
  webhook_url: optionalUrlSchema,
  webhook_secret_vault_name: z.string().trim().max(120).nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

const updateAppSchema = z.object({
  action: z.literal('update'),
  slug: slugSchema,
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  icon_url: optionalUrlSchema,
  launch_url: optionalUrlSchema,
  redirect_urls: z.array(z.string().trim().url()).optional(),
  allowed_roles: z.array(z.string().trim().min(1).max(64)).optional(),
  webhook_url: optionalUrlSchema,
  webhook_secret_vault_name: z.string().trim().max(120).nullable().optional(),
  is_active: z.boolean().optional(),
});

const createKeySchema = z.object({
  action: z.literal('create_key'),
  app_slug: slugSchema,
  label: z.string().trim().min(1).max(80).optional().default('Primary'),
});

const revokeKeySchema = z.object({
  action: z.literal('revoke_key'),
  app_slug: slugSchema,
  key_id: z.string().uuid(),
});

const unlinkMemberAuthSchema = z.object({
  action: z.literal('unlink_member_auth'),
  user_id: z.string().uuid(),
});

const payloadSchema = z.discriminatedUnion('action', [
  createAppSchema,
  updateAppSchema,
  createKeySchema,
  revokeKeySchema,
  unlinkMemberAuthSchema,
]);

export async function handleManageConnectedApp(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'manage-connected-app',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canManageAppAccess',
    rateLimit: {
      scope: 'manage-connected-app',
      windowMs: RATE_LIMIT_PRESETS.manageConnectedApp.windowMs,
      maxHits: RATE_LIMIT_PRESETS.manageConnectedApp.maxHits,
    },
    schema: payloadSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client, data: payload, userId, corsHeaders } = hook;
  const db = client;

  try {
    if (payload.action === 'create') {
      const { data, error } = await db
        .from('connected_apps')
        .insert({
          slug: payload.slug,
          name: payload.name,
          description: payload.description,
          icon_url: payload.icon_url ?? null,
          launch_url: payload.launch_url ?? null,
          redirect_urls: payload.redirect_urls,
          allowed_roles: payload.allowed_roles,
          webhook_url: payload.webhook_url ?? null,
          webhook_secret_vault_name: payload.webhook_secret_vault_name ?? null,
          is_active: payload.is_active,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === POSTGRES_ERROR_CODES.uniqueViolation) {
          return noStoreErrorResponse(
            corsHeaders,
            HTTP_STATUS.conflict,
            'A connected app with that slug already exists',
          );
        }
        return noStoreErrorResponse(
          corsHeaders,
          HTTP_STATUS.internalServerError,
          error.message ?? 'Failed to create connected app',
        );
      }

      return noStoreJsonResponse(
        corsHeaders,
        { success: true, app: data as ConnectedAppRow },
        HTTP_STATUS.created,
      );
    }

    if (payload.action === 'update') {
      const updates: Database['public']['Tables']['connected_apps']['Update'] = {};
      if (payload.name !== undefined) updates.name = payload.name;
      if (payload.description !== undefined) updates.description = payload.description;
      if (payload.icon_url !== undefined) updates.icon_url = payload.icon_url;
      if (payload.launch_url !== undefined) updates.launch_url = payload.launch_url;
      if (payload.redirect_urls !== undefined) updates.redirect_urls = payload.redirect_urls;
      if (payload.allowed_roles !== undefined) updates.allowed_roles = payload.allowed_roles;
      if (payload.webhook_url !== undefined) updates.webhook_url = payload.webhook_url;
      if (payload.webhook_secret_vault_name !== undefined) {
        updates.webhook_secret_vault_name = payload.webhook_secret_vault_name;
      }
      if (payload.is_active !== undefined) updates.is_active = payload.is_active;

      const { data, error } = await db
        .from('connected_apps')
        .update(updates)
        .eq('slug', payload.slug)
        .select('*')
        .maybeSingle();

      if (error) {
        return noStoreErrorResponse(
          corsHeaders,
          HTTP_STATUS.internalServerError,
          error.message ?? 'Failed to update connected app',
        );
      }

      if (!data) {
        return noStoreErrorResponse(corsHeaders, HTTP_STATUS.notFound, 'Connected app not found');
      }

      return noStoreJsonResponse(corsHeaders, { success: true, app: data as ConnectedAppRow });
    }

    if (payload.action === 'create_key') {
      const { plaintext, prefix } = generateConnectedAppKey();
      const keyHash = await sha256Hex(plaintext);

      const { data, error } = await db
        .from('connected_app_keys')
        .insert({
          app_slug: payload.app_slug,
          key_hash: keyHash,
          key_prefix: prefix,
          label: payload.label,
          created_by: userId,
        })
        .select('id, app_slug, key_prefix, label, created_by, created_at, last_used_at, revoked_at')
        .single();

      if (error) {
        if (error.code === '22023') {
          return noStoreErrorResponse(
            corsHeaders,
            HTTP_STATUS.conflict,
            error.message ?? 'Maximum of 2 active API keys reached',
          );
        }
        return noStoreErrorResponse(
          corsHeaders,
          HTTP_STATUS.internalServerError,
          error.message ?? 'Failed to create API key',
        );
      }

      return noStoreJsonResponse(
        corsHeaders,
        {
          success: true,
          key: data as ConnectedAppKeyRow,
          plaintext_key: plaintext,
        },
        HTTP_STATUS.created,
      );
    }

    if (payload.action === 'revoke_key') {
      const { data, error } = await db
        .from('connected_app_keys')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', payload.key_id)
        .eq('app_slug', payload.app_slug)
        .is('revoked_at', null)
        .select('id, app_slug, key_prefix, label, created_by, created_at, last_used_at, revoked_at')
        .maybeSingle();

      if (error) {
        return noStoreErrorResponse(
          corsHeaders,
          HTTP_STATUS.internalServerError,
          error.message ?? 'Failed to revoke API key',
        );
      }

      if (!data) {
        return noStoreErrorResponse(
          corsHeaders,
          HTTP_STATUS.notFound,
          'Active API key not found for this app',
        );
      }

      return noStoreJsonResponse(corsHeaders, { success: true, key: data as ConnectedAppKeyRow });
    }

    // action === 'unlink_member_auth'
    const { data, error } = await db
      .from('users')
      .update({ auth_user_id: null })
      .eq('id', payload.user_id)
      .select('id, auth_user_id')
      .maybeSingle();

    if (error) {
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        error.message ?? 'Failed to unlink member auth account',
      );
    }

    if (!data) {
      return noStoreErrorResponse(corsHeaders, HTTP_STATUS.notFound, 'Member not found');
    }

    return noStoreJsonResponse(corsHeaders, {
      success: true,
      unlinked: true,
      user_id: payload.user_id,
    });
  } catch (error) {
    console.error('[manage-connected-app] Unexpected error:', error);
    return noStoreErrorResponse(
      corsHeaders,
      HTTP_STATUS.internalServerError,
      'Internal server error',
    );
  }
}
