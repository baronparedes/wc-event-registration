# Feature Documentation

Welcome to the Event Registration Platform feature documentation. This folder contains business-friendly feature descriptions in Gherkin format—designed to be read and understood by product managers, QA teams, business analysts, and stakeholders.

## What Is This?

Each `.feature` file describes one user-facing capability of the platform in plain business language, organized by epic (Public Registration, Admin Authentication, Admin Events, etc.).

**Key principle**: All features are written without technical jargon. You will not see database terms, HTTP status codes, code variable names, or implementation details. Instead, you'll read about what users can do and what the system ensures.

## How to Navigate

Features are organized into 21 epic folders:

### 1. Public Registration (7 features)

- **Browse Events & Hub** (`1.1-browse-events.feature`): Users browse open events, published forms, Excuse/Long Leave shortcuts, Connected Apps, Recruitment banner, and past events on the Welcome Hub
- **ID-First Lookup** (`1.2-member-lookup.feature`): Members look up their profile by ID (or name when enabled), with signed-in auto-lookup and kiosk guards
- **Register with Dynamic Fields** (`1.3-register-with-fields.feature`): Members complete event-specific registration fields with conditional visibility, validation summaries, and duplicate policies
- **Registration Wizard** (`1.4-registration-wizard.feature`): 3-step registration flow (Scan, Confirm, Complete) with kiosk auto-reset timers disabled for signed-in members
- **Public Self-Registration** (`1.5-public-self-registration.feature`): Email-based public registration with duplicate hydration/guard, validation summary, and kiosk confirmation timeout
- **Public Capacity Rules** (`1.6-public-capacity-rules.feature`): Public registrations follow non-role option caps while role-allotted options remain role-neutral in public flow
- **Event Countdown** (`1.7-event-countdown.feature`): Live countdown page with cover photo, QR code, Add to Calendar, and shareable countdown image card

### 2. Admin Authentication (1 feature)

- **Admin Login** (`2.1-admin-login.feature`): Google/Yahoo OAuth and email/password authentication with backend RBAC verification and safe redirect handling

### 3. Admin Events (8 features)

- **View Events** (`3.1-view-events.feature`): Admins browse events via infinite scroll, search by title/slug, and launch Duplicate, Share Countdown, or Preview
- **Create Event** (`3.2-create-event.feature`): Admins create draft events with minimal required fields, access modes, duplicate policies, or "Draft with Hub AI"
- **Edit Event** (`3.3-edit-event.feature`): Admins update event details with save confirmation on published events and Restore to Draft
- **Publish Event** (`3.4-publish-event.feature`): Admins publish events (including zero-field events) via an inline requirements checklist
- **Archive Event** (`3.5-archive-event.feature`): Admins archive completed events and can restore archived events to Draft
- **Event Cover Photo** (`3.6-event-cover-photo.feature`): Admins upload, adjust/crop, and display cover photos across Hub cards, registration headers, and countdown pages
- **Preview Event** (`3.7-preview-event.feature`): Admins test event registration forms, conditional visibility, validation, audience modes, and simulated role capacities without saving data
- **Duplicate Event** (`3.8-duplicate-event.feature`): Admins clone an event's settings, registration fields, attendance settings, and attendance fields into a new draft

### 4. Admin Fields (2 features)

- **Configure Event Fields** (`4.1-configure-event-fields.feature`): Admins design dynamic fields across 16 field types with conditional visibility, applicability, AI generation, and published-event guardrails
- **Configure Option Capacity by Role** (`4.2-configure-option-capacity-by-role.feature`): Admins define per-option role allotments with derived option totals

### 5. Admin Registrations (12 features)

- **View Registrations** (`5.1-view-registrations.feature`): Admins browse member registrations via infinite scroll with realtime auto-refresh and search by name, member ID, email, or role
- **View Registration Detail** (`5.2-view-registration-detail.feature`): Admins view complete member registration records and formatted answers
- **Cancel Registration** (`5.3-cancel-registration.feature`): Admins cancel a member's registration
- **Reactivate Registration** (`5.4-reactivate-registration.feature`): Admins restore a cancelled registration
- **Export Registrations** (`5.5-export-registrations.feature`): Admins download registration data as CSV
- **View Public Registrations** (`5.6-view-public-registrations.feature`): Admins browse public self-registrations via infinite scroll with realtime auto-refresh
- **View Public Registration Detail** (`5.7-view-public-registration-detail.feature`): Admins view full details and responses for a public self-registration
- **Cancel Public Registration** (`5.8-cancel-public-registration.feature`): Admins cancel an active public self-registration
- **Reactivate Public Registration** (`5.9-reactivate-public-registration.feature`): Admins restore a cancelled public self-registration
- **Copy Registration Names** (`5.10-copy-registration-names.feature`): Admins copy names and selected fields to clipboard or open the standalone View Names view
- **Bulk Upload Registrations** (`5.11-bulk-upload-registrations.feature`): Admins download templates, validate previews, and bulk upload member or public registrations via CSV
- **View Unregistered Members** (`5.12-view-unregistered-members.feature`): Admins view and export the full event-level list of unregistered members

### 6. Admin Members (8 features)

- **View Members** (`6.1-view-members.feature`): Admins browse members via infinite scroll with Directory/Dashboard/Excuses tabs, status and contact filters, and bulk Actions
- **View Member Details** (`6.2-view-member-details.feature`): Admins manage member profiles, avatars, civil status, DGroup, Sunday availability, notes, Connected Apps, and lifecycle reactivation
- **Create Member** (`6.3-create-member.feature`): Admins manually add new members with required identity, role, and category fields
- **Update Member ID** (`6.4-update-member-id.feature`): Admins update a member's RFID/identifier with scanner auto-focus and conflict protection
- **Import Members via CSV & Sheets** (`6.5-import-members-csv.feature`): Admins preview diffs and atomically upsert members from CSV, Google Sheet Sync, or Google Sheet Reverse Sync
- **Member Notes** (`6.6-member-notes.feature`): Admins record and delete concise timestamped notes on member profiles
- **Members Dashboard & Excuses** (`6.7-members-dashboard-and-excuses.feature`): Admins inspect member analytics, commitment heatmaps, inactive/missing-VMT cohorts, and the excuses & long leaves directory
- **Member Workspace History** (`6.8-member-workspace-history.feature`): Admins inspect an individual member's Service Attendance, Event History, and Form Submissions sub-pages

### 7. System Features (8 features)

- **Auth Protection** (`7.1-auth-protection.feature`): Granular RBAC route gating, Not Found masking for unauthorized users, and offline check-in support
- **Event Availability** (`7.2-event-availability.feature`): System enforces event publication status and registration open/close windows
- **Error Handling** (`7.3-error-handling.feature`): Standardized Form Error Summaries with jump-to-first-error, error boundaries, toasts, and rate-limit feedback
- **Infinite Scroll Pagination** (`7.4-pagination.feature`): Automatic infinite-scroll loading across admin data lists with search/filter resets
- **App Notifications & Broadcasting** (`7.5-app-notifications-and-broadcasting.feature`): Multi-channel Push & Email broadcasts to All, Roles, Users, or Event Registrants with live audience reach, AI drafting, confirmation gate, and analytics
- **App Drawer Navigation** (`7.6-app-drawer-navigation.feature`): Permission-aware slide-out navigation with Main, Admin, Event, and Member workspace sections and live approval badges
- **Security Hardening** (`7.7-security-hardening.feature`): Proof-of-human verification on public flows and distributed rate limiting across sensitive operations
- **Theme & PWA UX** (`7.8-theme-and-pwa-ux.feature`): Light/Dark/System theme preferences and mobile standalone PWA pull-to-refresh

### 8. Event-Day Attendance Tracking (8 features)

- **Configure Attendance Settings** (`8.1-configure-attendance-settings.feature`): Admins enable attendance tracking, event check-in window enforcement, and per-timeslot check-in windows
- **Manage Pre-Event Attendance Data Collection** (`8.2-manage-pre-event-attendance-data-collection.feature`): Admins configure 15 field types with conditional visibility, Attendee Details with contact numbers, Saved Views, grouping, and column pickers
- **Check-In Registered Attendees** (`8.3-check-in-registered-attendees.feature`): Authorized operators check in attendees by name, email, or RFID scan with local cache and realtime updates
- **Handle Walk-In Check-In** (`8.4-handle-walk-in-check-in.feature`): Operators route unregistered attendees through same-day registration before standard check-in
- **Track Timeslot Attendance** (`8.5-track-timeslot-attendance.feature`): Operators record timeslot check-ins with Auto-Window Mode preselecting active slots and blocking closed windows
- **Export Attendance CSV** (`8.6-export-attendance-csv.feature`): Admins download attendance rosters and dashboard check-in reports as CSV
- **Bulk Edit Attendance Data via CSV** (`8.7-bulk-edit-attendance-data-via-csv.feature`): Admins download templates, edit locally, and upload bulk updates for attendance fields
- **Attendance Dashboard** (`8.8-attendance-dashboard.feature`): Admins monitor live check-in metrics, view all check-ins and per-timeslot tabs, and export check-in data

### 9. Account Access (2 features)

- **OAuth Sign-In** (`9.1-oauth-sign-in.feature`): Members and staff sign in via Google or Yahoo OAuth with persistent sessions and safe redirect handling
- **Role-Based Account Area** (`9.2-role-based-account-area.feature`): Signed-in users access their email-matched Member Profile, My Approvals inbox, and RBAC-authorized admin areas

### 10. Admin Services (5 features)

- **Missed Commitments** (`10.1-missed-commitments.feature`): Admins inspect and export volunteers who missed scheduled Sunday service commitments (9AM, 12NN, 3PM)
- **Attendance Forecast** (`10.2-attendance-forecast.feature`): Admins view upcoming Sunday forecasts using neutral Regular/Occasional/Infrequent/Excused tiers, configure system-wide targets & thresholds, share cards, and export CSV
- **Services Dashboard & Debrief** (`10.3-services-dashboard-and-debrief.feature`): Admins review Sunday/Month/Annual service attendance with realtime updates, Share Dashboard cards, and AI Weekly Debriefs
- **Commitment Dashboard & Attendance Data** (`10.4-commitment-dashboard-and-attendance-data.feature`): Admins analyze Q1–Q4/YTD volunteer fidelity scores, browse date-grouped attendance logs, and migrate historical service CSVs
- **Sunday Reminders & OIC Forecast Notifications** (`10.5-sunday-reminders-and-oic-forecast-notifications.feature`): Admins manage automated and manual Sunday volunteer reminders and OIC staffing forecast alerts

### 11. Admin Forms (5 features)

- **View Forms** (`11.1-view-forms.feature`): Admins view dynamic forms with Submission Window indicators and Preview actions
- **Create & Edit Form** (`11.2-create-edit-form.feature`): Admins configure form metadata, optional submission windows, member lookup modes, approval settings, AI drafting, and lifecycle status
- **Configure Form Fields** (`11.3-configure-form-fields.feature`): Admins manage 14 field types (including Rating and multi-approver Required Approval fields targeting specific users or roles), conditional visibility, and status guardrails
- **View Form Submissions** (`11.4-view-form-submissions.feature`): Admins review submissions with realtime auto-refresh, search, Status/Source filters, and filtered CSV export
- **Preview Form** (`11.5-preview-form.feature`): Admins preview forms across Member/Guest modes, verify submission window banners, and test validation/visibility without saving

### 12. Admin Hub Calendar (2 features)

- **View Hub Calendar** (`12.1-view-hub-calendar.feature`): Admins view monthly/daily Sunday rosters, staffing modeler deficits, neutral confidence tiers, scheduled recruitments (with Print All and Send Reminders), OIC Send Forecast triggers, and schedule exports
- **Stand-In Recommender** (`12.2-stand-in-recommender.feature`): Coordinators get cached, privacy-safe walk-in volunteer recommendations from deficit cards and dispatch multi-channel Viber/SMS/Email outreach

### 13. Chat (1 feature)

- **Hub AI Assistant** (`13.1-admin-chat-assistant.feature`): Admins query hub operations via Hub AI with suggested prompts, privacy-safe member `@mentions`, streaming abort, copyable replies, and two-phase event/form draft creation

### 14. Excuse Request (1 feature)

- **Submit Excuse Request** (`14.1-submit-excuse-request.feature`): Volunteers file Sunday excuse requests with commitment-aware date/slot filtering, staffing impact preview & confirmation, validation summaries, and kiosk guards

### 15. Approvals (3 features)

- **Unified Approval Workflow** (`15.1-unified-approval-workflow.feature`): End-to-end review workflow across Form Submissions, Long Leave Requests, and DGroup Leader Endorsements (including 2-step review and 3-step endorsement attestation wizards, role-based assignments, and magic links)
- **Admin Approvals Management** (`15.2-admin-approvals-management.feature`): Admins filter, inspect, delegate to SLODs, or decide approvals with explicit Admin Override warnings and Super Admin protection guardrails
- **My Approvals** (`15.3-my-approvals.feature`): Signed-in users review and decide approval requests assigned directly to them or to their roles in a dedicated in-app inbox

### 16. Long Leave Request (1 feature)

- **Submit Long Leave Request** (`16.1-submit-long-leave-request.feature`): Volunteers file multi-week Sunday long leave requests with required reasons, configurable minimum duration, overlap blocking, OIC notifications, and SLOD/Admin approval

### 17. Hello Carousel (1 feature)

- **View Hello Carousel** (`17.1-view-hello-carousel.feature`): Visitors view the 8-slide welcoming carousel with keyboard/touch navigation, 4.5s autoplay toggle, slide indicator dots, Restart, and fullscreen landscape controls

### 18. Public Forms (1 feature)

- **Public Form Submission** (`18.1-public-form-submission.feature`): Members and guests submit published forms respecting audience access, submission windows, member lookup modes, continuous RFID kiosk mode, duplicate policies, validation summaries, and approval confirmations

### 19. Admin Settings (7 features)

- **User Roles & RBAC Management** (`19.1-user-roles.feature`): Super admins assign roles to users and create, edit, or delete custom and non-Super Admin system roles and permissions
- **Email Templates** (`19.2-email-templates.feature`): Admins configure, preview, and maintain standardized notification email templates with fallback layouts
- **AI Generator** (`19.3-ai-generator.feature`): Admins generate draft event and form blueprints using Hub AI
- **Recruitment Settings** (`19.4-recruitment-settings.feature`): Recruitment managers configure general rules, member reactivation thresholds, role copy & attestations, doctrinal survey questions, Step 2 interview form templates, Step 5 role-based evaluation form templates (with live previews), and DGroup endorsement prompts
- **Admin Audit Logs** (`19.5-admin-audit-logs.feature`): Super admins search, filter by facets/source/date/correlation ID, inspect field-level diffs, and export immutable audit trails
- **Connected Apps & Identity Broker** (`19.6-connected-apps-and-identity-broker.feature`): Admins register partner apps, rotate API keys with zero downtime, bulk-manage member/role access, embed "Sign in with Welcome Hub", and dispatch revocation webhooks
- **System & Service Settings** (`19.7-system-and-service-settings.feature`): Admins navigate the permission-filtered Settings launchpad and configure staffing quotas, forecast thresholds, scoring & leave policies, roles/time slots, and automated jobs

### 20. Volunteer Recruitment (5 features)

- **Recruitment Application & Progress Portal** (`20.1-recruitment-application.feature`): Staff submit walk-in applications (including inactive member full-reactivation pre-fill) and applicants track 9-step progress via expiring magic tracking links
- **Admin Recruitment Pipeline** (`20.2-admin-recruitment-pipeline.feature`): Reviewers, managers, assigned coaches, and deployers manage the 9-step pipeline with collapsible sidebar/drawer navigation, sub-modal scheduling, digital interview and role-based evaluation wizards, audited DGroup endorsement overrides, batch scheduling and completion, reactivation badges, deep-linking, and shareable/printable applicant info sheets
- **Legacy Recruitment CSV Import** (`20.3-legacy-recruitment-csv-import.feature`): Recruitment managers download a 42-column template, preview/validate legacy rows, and bulk-import historical applications
- **Inactive Member Reactivation** (`20.4-inactive-member-reactivation.feature`): Admins evaluate deactivated members against configurable inactivity thresholds for direct restore, orientation-only reactivation, full recruitment, or audited admin bypass
- **Recruitment Activity Reminders** (`20.5-recruitment-activity-reminders.feature`): Automated and manually triggered email, push, and in-app reminders for upcoming scheduled recruitment sessions

### 21. Member Profile (1 feature)

- **View Member Profile** (`21.1-view-member-profile.feature`): Signed-in members view their Info, Events, Forms, Commitments (with mobile current-week Sunday default, Long Leave filing, and Filed Excuses), and Connected Apps tabs

### Future/Planned (5 features in `future/` subfolder)

- **Event Scoping** (`future/8.1-event-scoping.feature`): Admins limited to their own assigned events
- **Async CSV Export** (`future/8.2-async-csv-export.feature`): Background export jobs for very large registration volumes
- **Analytics Dashboard** (`future/8.3-analytics-dashboard.feature`): Cross-platform BI analytics, custom report builder, and anomaly alerts
- **Role-Based Field Visibility** (`future/8.5-role-based-visibility.feature`): Show/hide fields directly by member role
- **Combined Registrations View** (`future/8.7-combined-registrations-view.feature`): Unified list combining member and public registrations

## How to Read a Feature File

Each feature file follows this structure:

```gherkin
Feature: [Business capability in plain language]
  As a [user role]
  I want to [what they can do]
  So that [business value/outcome]

  Context: Business Rules
    - Rule 1: ...
    - Rule 2: ...
    - Constraints: ...

  Scenario: [Human-readable description of a specific case]
    Given [starting condition]
    When [action user takes]
    Then [expected outcome]
    And [additional verification]

  Scenario: [Another case - perhaps an error scenario]
    Given [precondition]
    When [action]
    Then [expected behavior]
```

### Scenario Types

Each feature includes comprehensive scenarios covering:

1. **Happy Path** (~1-2 scenarios): Main workflow succeeds as expected
2. **Error Cases** (~1-2 scenarios): Invalid inputs, missing data, conflicts prevented
3. **Edge Cases** (~1-2 scenarios): Boundary conditions, state restrictions, special scenarios

Total: ~4-6 scenarios per feature for thorough coverage.

## Business Rules Section

Every feature includes a **Context** section at the top listing business rules in plain language. These are the non-negotiable constraints and requirements:

- **Validation rules**: What data is required or restricted
- **State restrictions**: What you can/cannot do in different states
- **Constraints**: Immutable fields, unique requirements, dependencies
- **Policies**: How the system makes decisions (e.g., duplicate policy rules)

## Typical Scenario Flow

Most scenarios follow this pattern:

```gherkin
Scenario: [What happens in this case]
  Given [I am in this situation / have this data / am in this state]
  When [I perform this action]
  Then [this outcome occurs]
  And [additional verification or cascade effect]
```

**Plain language example:**

```gherkin
Scenario: Member successfully completes registration
  Given I am viewing an open event and have looked up my member ID
  When I fill in all required registration fields and click Submit
  Then my registration is saved
  And I see a confirmation with my registration number
  And I can no longer edit my responses (unless event allows updates)
```

## How Business Teams Use This

### Product Managers

- Use features as the source of truth for product scope
- Share features with stakeholders to align on capabilities
- Reference features when prioritizing new work
- Track feature completion against roadmap

### QA / Test Teams

- Each scenario is a test case
- Verify all scenarios pass before shipping
- Use happy path for smoke tests
- Use error/edge scenarios for thorough test coverage

### Developers

- Reference features before starting work
- Ensure implementation satisfies all scenarios
- Use feature files to validate completeness
- Share features with stakeholders to confirm understanding

### Stakeholders / Business Users

- Read features to understand what the system can do
- No technical knowledge required to understand features
- Use scenarios to validate feature behavior
- Reference features in requirements and acceptance sign-offs

## Versioning & Updates

When features change:

1. Update the `.feature` file to reflect new behavior
2. Add a scenario for new behavior
3. Mark deprecated scenarios with `# DEPRECATED` if behavior changes
4. Commit with clear message: `"docs(features): update X capability in Y feature"`

## Future Features

See the `future/` subfolder for planned capabilities not yet implemented. The `future/README.md` contains the product roadmap and estimated priorities.

## Questions?

If a feature is unclear or a scenario is ambiguous:

1. Check the Context section for business rules
2. Review similar features to understand pattern
3. Reach out to the product team for clarification

---

**Last updated**: 2026-12-29  
**Created for**: Event Registration Platform  
**Audience**: Product, QA, Development, Business Stakeholders
