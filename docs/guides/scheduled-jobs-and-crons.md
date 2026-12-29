# Scheduled Jobs & Automated Crons Guide

This document is the master architectural and operational guide for all recurring and scheduled background workloads in Welcome Hub. It covers database cron jobs (`pg_cron`), Edge Function workers (`pg_net`), asynchronous queues (`pgmq`), and infrastructure automation workflows (GitHub Actions).

---

## 1. High-Level Architecture

The repository employs a decoupled, fault-tolerant background architecture:

```mermaid
flowchart TD
    subgraph Scheduler["pg_cron (Database Cron Scheduler)"]
        C1["Friday 06:00 PHT<br/>(generate email reminders)"]
        C2["Friday 06:00 PHT<br/>(generate push reminders)"]
        C3["Friday 06:00 PHT<br/>(excused export email)"]
        C4["Monday 08:00 PHT<br/>(Sunday debrief cron)"]
        C5["Every 15 Minutes<br/>(email sweeper)"]
        C6["Every 15 Minutes<br/>(push sweeper)"]
        C7["Daily 02:00 PHT<br/>(Google Sheet member sync)"]
    end

    subgraph Dispatch["pg_net & Immediate Dispatch"]
        C1 -->|Generate & Enqueue| Q1[(PGMQ: email_notifications)]
        C1 -->|Immediate POST| E1[Edge Function:<br/>cron-process-email-queue]
        C2 -->|Generate & Enqueue| Q2[(PGMQ: push_notifications)]
        C2 -->|Immediate POST| E2[Edge Function:<br/>cron-process-push-reminders]
        C3 -->|Direct HTTP POST| E3[Edge Function:<br/>cron-upcoming-sunday-excused-export-email]
        C4 -->|Direct HTTP POST| E4[Edge Function:<br/>cron-weekly-sunday-debrief]
        C5 -.->|Fallback Sweeper POST| E1
        C6 -.->|Fallback Sweeper POST| E2
        C7 -->|Direct HTTP POST| E5[Edge Function:<br/>cron-sync-members-sheet]
    end

    subgraph Queues["Message Queues & Processing"]
        Q1 --> E1
        Q2 --> E2
    end

    subgraph External["Third-Party Providers & APIs"]
        E1 -->|Batch Send| RESEND[Resend API]
        E2 -->|Web Push RFC 8291| FCM[Web Push / FCM Gateways]
        E3 -->|Summary + CSV| RESEND
        E4 -->|AI Analysis| GEMINI[Google Gemini API]
        E4 -->|Enqueue Brief Email| Q1
        E5 -->|Read Sheet Rows| GSHEETS[Google Sheets API v4]
    end
```

---

## 2. Master Schedules & Catalog

All cron schedules defined in PostgreSQL migrations run against **UTC**. The application business schedule operates in **Asia/Manila (PHT / UTC+8)**.

### 2.1 Database & Edge Function Cron Jobs (`pg_cron`)

| Job Identifier                                     | Cron Expression | UTC Schedule     | Asia/Manila (PHT) | Worker / Target                                                                                      | Idempotency / Deduplication                                                |
| :------------------------------------------------- | :-------------- | :--------------- | :---------------- | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| `generate_upcoming_sunday_email_reminders_friday`  | `0 22 * * 4`    | Thursday 22:00   | Friday 06:00      | `public.generate_and_dispatch_upcoming_sunday_email_reminders()` &rarr; `cron-process-email-queue`   | Checked via `public.email_reminder_logs.sunday_date` (unique constraint)   |
| `process_email_queue_15m`                          | `*/15 * * * *`  | Every 15 minutes | Every 15 minutes  | `cron-process-email-queue` via `net.http_post`                                                       | PGMQ visibility timeout (30s) + message archiving                          |
| `generate_upcoming_sunday_push_reminders_friday`   | `0 22 * * 4`    | Thursday 22:00   | Friday 06:00      | `public.generate_and_dispatch_upcoming_sunday_push_reminders()` &rarr; `cron-process-push-reminders` | Checked via `public.push_reminder_logs.sunday_date` (unique constraint)    |
| `process_push_reminders_15m`                       | `*/15 * * * *`  | Every 15 minutes | Every 15 minutes  | `cron-process-push-reminders` via `net.http_post`                                                    | PGMQ visibility timeout (30s) + message archiving                          |
| `upcoming_sunday_excused_export_email_friday`      | `0 22 * * 4`    | Thursday 22:00   | Friday 06:00      | `cron-upcoming-sunday-excused-export-email` via `net.http_post`                                      | Rate limited (`1 hit/60s`) + generated once per Friday trigger             |
| `upcoming_sunday_forecast_friday_morning`          | `0 1 * * 5`     | Friday 01:00     | Friday 09:00      | `cron-upcoming-sunday-forecast` via `net.http_post`                                                  | Rate limited (`10 hits/60s`) + configurable recipient roles (`OIC`)        |
| `upcoming_recruitment_reminders_friday_morning`    | `0 1 * * 5`     | Friday 01:00     | Friday 09:00      | `cron-upcoming-recruitment-reminders` via `net.http_post`                                            | Rate limited (`10 hits/60s`) + skips when disabled or 0 upcoming sessions  |
| `sweep_expired_app_access_grants_5m`               | `*/5 * * * *`   | Every 5 minutes  | Every 5 minutes   | `public.sweep_expired_app_access_grants()` &rarr; `app_access_webhooks` queue                        | Marks `app_access_grants.expiry_notified_at` with `for update skip locked` |
| `dispatch_app_access_webhooks_15m`                 | `*/15 * * * *`  | Every 15 minutes | Every 15 minutes  | `dispatch-app-access-webhooks` via `net.http_post`                                                   | PGMQ visibility timeout (30s), event ID header, DLQ after 5 attempts       |
| `cleanup_app_access_housekeeping_daily`            | `0 18 * * *`    | Daily 18:00      | Daily 02:00       | `public.cleanup_app_access_housekeeping()`                                                           | Idempotent delete of expired auth codes (> 1h) & events (> 90d)            |
| `weekly_sunday_debrief_monday_morning`             | `0 0 * * 1`     | Monday 00:00     | Monday 08:00      | `cron-weekly-sunday-debrief` via `net.http_post`                                                     | Deduplicated by target Sunday in `public.service_weekly_briefs`            |
| `reverse_sync_disabled_members_google_sheet_daily` | `55 17 * * *`   | Daily 17:55      | Daily 01:55       | `sync-disabled-members-to-sheet` via `net.http_post`                                                 | Idempotent `_deleted` RFID suffix append; skips already-marked rows        |
| `sync_members_google_sheet_daily`                  | `0 18 * * *`    | Daily 18:00      | Daily 02:00       | `cron-sync-members-sheet` via `net.http_post`                                                        | Upsert by `member_id` (RFID) or name triplet; rate limited (`5 hits/60s`)  |
| `cleanup_expired_edge_rate_limit_buckets`          | `0 * * * *`     | Hourly (:00)     | Hourly (:00)      | `public.cleanup_expired_edge_rate_limit_buckets()`                                                   | Deletes rows expired >5m ago from `public.edge_rate_limit_buckets`         |

### 2.2 Infrastructure & CI/CD Scheduled Workflows (GitHub Actions)

| Workflow File                                    | Cron Expression | Schedule (UTC)                      | Purpose                                                                                                                                                           |
| :----------------------------------------------- | :-------------- | :---------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/supabase-backup.yml`          | `0 17 * * 0`    | Sunday 17:00 (Monday 01:00 PHT)     | Runs `pg_dump` on production PostgreSQL database, compresses dump, and uploads to Cloudflare R2 bucket.                                                           |
| `.github/workflows/archive-cron-run-details.yml` | `0 17 14 * *`   | 14th 17:00 (15th 01:00 PHT) monthly | Exports `cron.job_run_details` older than the current Asia/Manila month to Cloudflare R2 (`cron-run-details/` CSV), deletes archived rows, and vacuums the table. |
| `.github/workflows/supabase_keepalive.yml`       | `0 0 */4 * *`   | Every 4 days at 00:00               | Headless Playwright browser ping to prevent Supabase inactivity pausing.                                                                                          |
| `.github/workflows/codeql.yml`                   | `30 3 * * 1`    | Monday 03:30                        | Automated security code scanning and vulnerability detection across TypeScript/JavaScript.                                                                        |

---

## 3. Security, Authentication & Secret Resolution

All HTTP invocations initiated by database cron jobs use a secure multi-layer authorization scheme:

```mermaid
sequenceDiagram
    participant Cron as pg_cron / SQL Runner
    participant Vault as Supabase Vault / Settings
    participant Net as pg_net (net.http_post)
    participant Edge as Edge Function (useEdgeHook)

    Cron->>Vault: Resolve project_url & cron_role_key
    Vault-->>Cron: Decrypted secrets
    Cron->>Net: net.http_post(url, headers: {'X-Cron-Key': cron_key})
    Net->>Edge: POST /functions/v1/<cron-function>
    Edge->>Edge: Validate X-Cron-Key against CRON_ROLE_KEY
    Edge-->>Net: 200 OK (Job Executed)
```

### 3.1 Vault Resolution Strategy

To ensure credentials remain decoupled from SQL migrations, scheduled jobs query Supabase Vault first, falling back to database parameters:

```sql
select
  coalesce(
    (
      select
        decrypted_secret
      from
        vault.decrypted_secrets
      where
        name = 'project_url'
      limit
        1
    ),
    current_setting ('app.settings.project_url', true)
  ) as project_url,
  coalesce(
    (
      select
        decrypted_secret
      from
        vault.decrypted_secrets
      where
        name = 'cron_role_key'
      limit
        1
    ),
    current_setting ('app.settings.cron_role_key', true)
  ) as cron_role_key;
```

### 3.2 Edge Function Header Verification

Edge functions that handle cron jobs configure `useEdgeHook` with:

- `allowCronRole: true`
- `allowServiceRole: true`
- `requireAdmin: true`

`useEdgeHook` validates that incoming requests carry an `X-Cron-Key` matching the server environment `CRON_ROLE_KEY`.

---

## 4. Workload Details & Operational Runbooks

### 4.1 Sunday Volunteer Reminders (Email & Push)

- **Generation (Friday 06:00 PHT)**:
  1. Computes the upcoming Sunday date relative to Manila timezone (`Asia/Manila`).
  2. Resolves Sunday commitment metadata (`first_sunday` through `fifth_sunday`) for all active users.
  3. Checks idempotency:
     - Emails: Writes to `email_reminder_logs(sunday_date)`. If an entry exists, returns `0`.
     - Push: Writes to `push_reminder_logs(sunday_date)`. If an entry exists, returns `0`.
  4. Enqueues messages to PGMQ (`email_notifications` and `push_notifications`).
  5. Fires an **immediate execution** via `pg_net` (`trigger_email_processor()` or `trigger_push_reminder_processor()`).
- **Sweeper Fallback (Every 15 minutes)**:
  - `process_email_queue_15m` and `process_push_reminders_15m` ping the workers every 15 minutes to drain any remaining messages, handling transient network errors or rate limit pauses.

### 4.2 Excused Volunteers Leadership Export (`cron-upcoming-sunday-excused-export-email`)

- **Schedule**: Every Friday at 06:00 AM PHT (`0 22 * * 4` UTC).
- **Process**:
  1. Queries `approved_service_excuse_sundays_view` for members with approved leave covering the upcoming Sunday.
  2. Renders an HTML summary table broken down by service time.
  3. Formats an attached CSV file (`excused-volunteers-YYYY-MM-DD.csv`).
  4. Sends directly to `UPCOMING_SUNDAY_TARGET_EMAIL` via Resend API.

### 4.3 Weekly Sunday Debrief (`cron-weekly-sunday-debrief`)

- **Schedule**: Every Monday at 08:00 AM PHT (`0 0 * * 1` UTC).
- **Process**:
  1. Retrieves finalized attendance and volunteer statistics for the preceding Sunday via `get_service_dashboard_attendance_summary`.
  2. Submits anonymized metrics to Google Gemini AI to analyze volunteer turnout rates, deficit patterns, and key operational takeaways.
  3. Upserts the debrief into `public.service_weekly_briefs`.
  4. Enqueues a notification email to administrators with the executive summary and a direct link to the Services Dashboard ([`/admin/services`](/admin/services)).

### 4.4 Daily Google Sheet Member Sync (`cron-sync-members-sheet`)

- **Schedule**: Daily at 02:00 AM PHT (`0 18 * * *` UTC).
- **Required Edge Function Secrets**:
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL`: Google Cloud Service Account email with **Viewer** access on the Sheet.
  - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: PKCS8 private key from the Service Account JSON key (escaped `\n` supported).
  - `GOOGLE_SHEETS_SPREADSHEET_ID`: Spreadsheet ID from the Sheet URL (`/d/<ID>/edit`).
  - `GOOGLE_SHEETS_GID` _(optional; defaults to the first tab)_: Permanent numeric tab ID from the Sheet URL (`#gid=<GID>`). The function resolves the tab's current title at runtime and reads all populated rows and columns—surviving tab renames and added/reordered columns.
- **Process**:
  1. Signs a short-lived Google OAuth2 JWT (`RS256`) using Web Crypto, resolves the target tab title via Sheets metadata, and fetches the full tab from Google Sheets API v4.
  2. Maps core columns (`RFID` &rarr; `member_id`, `Firstname`, `Surname`, `Nickname`, `Role`, `Category`) and Sheet metadata columns (`1st Sunday`–`5th Sunday`, `SR_PWD`, `IsOIC`, `VolunteerID`, `Blockage Count`, `Manual Entry Count`, `Pref_Tables`), ignoring `Timestamp` and `__PowerAppsId__`.
  3. Marks blank Sheet metadata cells in `clear_metadata_keys` so emptied commitments/flags are cleanly removed from `public.users.metadata` without overwriting app-managed fields (`email`, `phone`, `date_of_birth`, avatars, recruitment/DGroup metadata).
  4. Skips invalid or conflicting rows (duplicates, missing required fields) instead of aborting the batch, applies all valid upserts via `apply_bulk_member_upsert`, and logs/returns `{ inserted_count, updated_count, skipped_count, total_sheet_rows, errors }`.

### 4.5 Daily Reverse Sync of Disabled Members (`sync-disabled-members-to-sheet`)

- **Schedule**: Daily at 01:55 AM PHT (`55 17 * * *` UTC), running five minutes before the forward sheet sync.
- **Process**: Appends `_deleted` to RFID cells in the Google Sheet for deactivated members (`is_active = false`), skipping rows already marked, so the subsequent forward sync preserves deactivation state.

### 4.6 OIC Upcoming Sunday Forecast (`cron-upcoming-sunday-forecast`)

- **Schedule**: Every Friday at 09:00 AM PHT (`0 1 * * 5` UTC); also manually triggerable from `/admin/hub-calendar`.
- **Process**: Evaluates upcoming Sunday staffing coverage, groups/sorts the watchlist using neutral `Regular` / `Occasional` / `Infrequent` reliability tiers with an email color legend, and delivers email and push notifications to configured recipient roles (default `OIC`).

### 4.7 Upcoming Recruitment Activity Reminders (`cron-upcoming-recruitment-reminders`)

- **Schedule**: Every Friday at 09:00 AM PHT (`0 1 * * 5` UTC); configurable via `/admin/settings/system` (Automated Jobs) and manually triggerable from `/admin/hub-calendar` (`canManageRecruitment`).
- **Process**: Dispatches email (`recruitment-activity-reminder`, `recruitment-coach-reminder`, `recruitment-upcoming-digest`), Web Push, and in-app reminders to scheduled applicants, assigned coaches, and configured leadership digest roles. Skips when disabled or when zero upcoming sessions exist.

### 4.8 Connected Apps Webhooks & Housekeeping (`dispatch-app-access-webhooks`, SQL Sweeps)

- **Schedules**: `sweep_expired_app_access_grants_5m` (every 5 min), `dispatch_app_access_webhooks_15m` (every 15 min), `cleanup_app_access_housekeeping_daily` (daily 02:00 PHT), and `cleanup_expired_edge_rate_limit_buckets` (hourly).
- **Process**: Enqueues and delivers signed `access.revoked` webhooks to partner apps with up to 5 retry attempts before DLQ archival, purges expired auth codes/event logs, and cleans up expired distributed rate-limit buckets.

---

## 5. Inspection, Monitoring & Manual Testing

### 5.1 Inspecting Active Database Crons

Run in the Supabase SQL Editor:

```sql
-- View all registered cron jobs
select
  jobid,
  jobname,
  schedule,
  active,
  command
from
  cron.job
order by
  jobname;

-- Inspect execution history and failures
select
  jobid,
  runid,
  job_pid,
  status,
  return_message,
  start_time,
  end_time
from
  cron.job_run_details
order by
  start_time desc
limit
  25;
```

### 5.2 Manually Triggering a Scheduled Job

To trigger any cron job manually outside its scheduled window:

```sql
-- Trigger Email Reminders Generation & Worker
select
  public.generate_and_dispatch_upcoming_sunday_email_reminders ();

-- Trigger Push Reminders Generation & Worker
select
  public.generate_and_dispatch_upcoming_sunday_push_reminders ();

-- Trigger Queue Sweepers Directly
perform public.trigger_email_processor ();

perform public.trigger_push_reminder_processor ();
```

To invoke an Edge Function worker directly via HTTP terminal:

```bash
curl -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/cron-process-email-queue" \
  -H "Content-Type: application/json" \
  -H "X-Cron-Key: <CRON_ROLE_KEY>"
```

### 5.3 Unregistering or Rescheduling a Job

Always follow the standard unschedule-before-schedule pattern:

```sql
begin;
do $$
begin
  perform cron.unschedule('job_name_here');
exception when others then
  null;
end $$;

select cron.schedule(
  'job_name_here',
  '0 22 * * 4',
  $$ select public.some_scheduled_function(); $$
);
commit;
```

---

## 6. Related Documentation

- [Automated Sunday Email Reminders Guide](file:///Users/baronpatrickparedes/Projects/wc-event-registration/docs/guides/automated-sunday-email-reminders.md)
- [Automated Sunday Service Push Reminders Guide](file:///Users/baronpatrickparedes/Projects/wc-event-registration/docs/guides/automated-sunday-push-reminders.md)
- [Email Notifications & Templates Reference](file:///Users/baronpatrickparedes/Projects/wc-event-registration/docs/guides/email-notifications-and-templates.md)
- [Database Backup Guide](file:///Users/baronpatrickparedes/Projects/wc-event-registration/docs/guides/backup-guide.md)
- [Background Jobs Skill](file:///Users/baronpatrickparedes/Projects/wc-event-registration/.agent/skills/background-jobs/skill.md)
