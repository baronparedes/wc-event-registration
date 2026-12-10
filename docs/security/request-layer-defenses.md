# Request Layer Defenses

Last updated: 2026-08-12

## Overview

Public Edge Functions use a **layered defense** to prevent abuse. This document explains each layer and what it protects against.

## Current Layers (Implemented)

### 1. CORS Allowlist ⚠️ Browser-Only

- **What it does:** Prevents browsers from making requests to disallowed origins via `Origin` header validation.
- **Threat model:** Stops browser-based CSRF and cross-origin access attempts.
- **Limitation:** Non-browser clients (scripts, bots, curl, etc.) can spoof or omit the `Origin` header entirely.
- **Verdict:** One layer of defense, **not standalone protection**.

### 2. Rate Limiting (In-Memory, Per-Instance) + Suspicious Request Detection

- **What it does:**
  - Tracks request volume by IP/origin and rejects high-frequency requests with 429 status.
  - Detects suspicious requests (missing User-Agent, known bot patterns) and applies 80% stricter rate limits.
- **Presets (browser clients):**
  - Public registration submit: 20 requests/min (4 for suspicious)
  - Member lookup: 60 requests/min (12 for suspicious)
  - Event detail/fields: 30 requests/min (6 for suspicious)
- **Threat model:** Prevents simple request floods; makes bot abuse harder by reducing limit for non-browser clients.
- **Limitation:** Buckets are in-memory and per-instance; distributed attacks still possible.
- **Verdict:** Good deterrent against casual abuse; sophisticated attackers with spoofed User-Agents can still exceed limits.

### 3. Request Validation

- **What it does:** Validates request body against Zod schemas before processing.
- **Threat model:** Rejects malformed or unexpected payloads early.
- **Verdict:** Good hygiene; prevents injection and logic errors.

### 4. Server-Side Business Gates

- **What it does:** Enforces event availability (published, open registration window, etc.) server-side.
- **Threat model:** Prevents bypassing frontend UI constraints.
- **Verdict:** Essential; must always be enforced.

## Gaps & Future Work

### High Priority: Proof-of-Human (Cloudflare Turnstile) ✅ IMPLEMENTED

- **What it does:** Verifies Cloudflare Turnstile tokens (`X-Captcha-Token` header) via `_shared/security/captcha.ts` and `useEdgeHook({ requireCaptcha: true })` against Cloudflare's `siteverify` endpoint when `TURNSTILE_SECRET_KEY` is configured in non-local environments. Automatically bypasses authenticated Supabase sessions (Google OAuth members and signed-in admin kiosks) and local dev (`RUNTIME_ENV=local`).
- **Where:** High-risk public endpoints:
  - `member-lookup`
  - `submit-public-registration`
  - `submit-registration-v2`
  - `submit-form-submission`
  - `submit-service-excuse`
- **Frontend:** `TurnstileWidget` mounted on public registration, form submission, and excuse request pages; automatically attaches `X-Captcha-Token` via `createEdgeFunctionCaller`.
- **Timeline:** Completed 2026-12-10.

### Medium Priority: Distributed Rate Limiting ✅ IMPLEMENTED

- **What it does:** Atomic Postgres-backed fixed-window rate limiting (`public.edge_rate_limit_buckets` + `public.check_and_increment_rate_limit` RPC) shared across all Edge Function isolates and surviving cold starts, with automatic fail-open fallback to in-memory limiting if the RPC is unavailable and an hourly `pg_cron` cleanup sweep.
- **Where:** All public Edge Functions using `publicRateLimit` and admin endpoints using `rateLimit` via `_shared/edge.ts`.
- **Timeline:** Completed 2026-12-10.

### Medium Priority: Request Fingerprinting ✅ IMPLEMENTED

- **What it does:** Detect suspicious requests (missing/bot User-Agent) and apply stricter rate limits (20% of normal).
- **Patterns detected:**
  - Missing User-Agent header
  - CLI tools: curl, wget, python, ruby, java, node, etc.
  - Bot signatures: bot, crawler, spider, scraper
- **Effect:** Non-browser clients hit rate limits 5x faster than legitimate browser users.
- **Timeline:** Completed 2026-08-12.

## Deployment Checklist

Before wider user rollout, verify:

- [x] Request fingerprinting implemented: detects suspicious User-Agents and applies stricter rate limits
- [x] Proof-of-human (CAPTCHA) implemented on high-risk endpoints (activate in prod by setting `VITE_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`)
- [ ] Regression tests pass for blocked scenarios (unpublished events, closed windows, unauthorized access)
- [ ] Rate limit presets reviewed against expected load (remember: 20% effective limits for suspicious requests)
- [ ] `ALLOWED_ORIGINS` correctly configured for deployment environment
- [ ] Production `RUNTIME_ENV=production` prevents localhost origins in allowlist

## References

- [Data Security Implementation and Gaps](./data-security-implementation-and-gaps.md) (Medium Priority section)
- Edge Functions security helpers: `supabase/functions/_shared/security.ts`
- Rate limit constants: `supabase/functions/_shared/constants.ts`
