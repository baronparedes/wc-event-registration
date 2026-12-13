---
name: email-templates
description: 'Authoring, registering, and testing standardized email templates across Resend HTML files, public.email_templates seeds, and Supabase Edge Function fallback builders. Activate whenever adding, editing, or debugging transactional or broadcast email notifications.'
---

# Email Templates & Resend Standardization Guide

**Context:** Welcome Hub uses **Resend** as the primary email template engine so administrators can update copy and layout in the Resend UI without code deploys. The repository maintains 1:1 source-controlled HTML reference files (`email-templates/<slug>.html`), a typed slug/variable registry (`supabase/functions/_shared/emailTemplates/registry.ts`), and lightweight in-code fallback layouts (`renderBaseEmailLayout`) for local development and unconfigured placeholder templates.

---

## 1. Non-Negotiable Rules

1. **Single Source of Truth for Slugs & Variables:** Every queued email slug MUST be registered in `supabase/functions/_shared/emailTemplates/registry.ts` (`EMAIL_TEMPLATE_SLUGS` and `EMAIL_TEMPLATE_CONTRACTS`). Never hardcode raw `template_slug` string literals in Edge Functions.
2. **1:1 File Naming:** Every managed slug MUST have a matching Resend-ready HTML file at `email-templates/<slug>.html` (exact filename match to the database slug).
3. **Database Seed Required:** Every slug MUST be seeded in `public.email_templates` via a migration (with `resend_template_id = 'tmpl_<slug>_placeholder'` and `on conflict (slug) do nothing`) so it appears immediately in `/admin/settings/email-templates`.
4. **One Fallback Layout Engine:** All in-code fallback HTML MUST use `renderBaseEmailLayout` from `supabase/functions/_shared/emailTemplates/base.ts` (or `wrapPlainTextAsHtml`, which delegates to `renderBaseEmailLayout`). Never inline custom HTML email layouts inside feature Edge Functions.
5. **Exact Mustache Variable Parity (No Conditional Section Blocks):** Every `{{{variable}}}` tag used in `email-templates/<slug>.html` MUST be declared in `EMAIL_TEMPLATE_CONTRACTS[slug].variables` and emitted in the `metadata` object passed to `enqueueEmailNotification` / `enqueueEmailNotificationsBatch`. **Never** use Mustache section blocks (`{{#var}}`, `{{/var}}`, `{{^var}}`) in Resend HTML templates — Resend only supports `{{{variable}}}` substitution and renders section tags as literal text. Also never split CTA text and arrows into adjacent `<a>` tags.
6. **Direct Dispatch Exception:** Only system reports requiring file attachments (e.g., `cron-upcoming-sunday-excused-export-email` CSV attachment) may bypass PGMQ and call `sendResendEmail` directly.

---

## 2. Step-by-Step Checklist for Adding a New Email Notification

1. **Register the slug & variables** in `supabase/functions/_shared/emailTemplates/registry.ts`:
   - Add a constant to `EMAIL_TEMPLATE_SLUGS`.
   - Add an entry to `EMAIL_TEMPLATE_CONTRACTS` specifying `slug`, `htmlFile: '<slug>.html'`, and `variables`.
2. **Seed `public.email_templates`** using a timestamped migration (see `database-migrations` skill):
   - Insert `(slug, name, resend_template_id, required_variables)` with `on conflict (slug) do nothing`.
3. **Add the fallback builder** in `supabase/functions/_shared/emailTemplates/<camelCaseName>.ts`:
   - Export a typed `build<Name>Email(...)` returning `{ subject, html, text }` using `renderBaseEmailLayout`.
   - Re-export it from `supabase/functions/_shared/emailTemplates/index.ts`.
4. **Add the Resend HTML template** at `email-templates/<slug>.html`:
   - Use table-based responsive layout matching the existing Welcome Hub templates and triple-brace Mustache tags (`{{{var}}}`).
5. **Enqueue in the Edge Function**:
   - Call `enqueueEmailNotification` (or `enqueueEmailNotificationsBatch`) with `template_slug: EMAIL_TEMPLATE_SLUGS.<KEY>`, `subject`, `html`, `text`, and `metadata` containing all declared variables, followed by `triggerEmailProcessor(supabase)`.
6. **Update Docs & Tests**:
   - Document the slug and variables in `email-templates/README.md` and `docs/guides/email-notifications-and-templates.md`.
   - Add unit tests for the builder in `supabase/functions/_shared/emailTemplates/__tests__/templates.test.ts`.
   - Run `npm run precommit` — the contract guardrail test in `templates.test.ts` automatically verifies that `email-templates/<slug>.html` exists and contains no undeclared Mustache tags.

---

## 3. Dispatcher Fallback Behavior (`cron-process-email-queue`)

Both `directDispatcher.ts` and `outlookBatchDispatcher.ts` resolve messages in the same order:

1. Look up `template_slug` in `public.email_templates`. If `resend_template_id` is configured (non-empty and does not contain `placeholder`), dispatch using the Resend template and `metadata` variables.
2. Otherwise, fall back to `payload.html` if provided.
3. Otherwise, wrap `payload.text` via `wrapPlainTextAsHtml` (which renders inside `renderBaseEmailLayout`).
