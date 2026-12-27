# Future Features Roadmap

This folder contains planned features not yet implemented in the Event Registration Platform. These features represent the product roadmap and prioritization for upcoming phases.

## Overview

**Current Status**: Active Production Platform (v1.2+)

**Time Horizon**: Backlog of planned enhancements prioritized by business impact and architectural readiness.

## Future Features (Planned)

### 8.1 Event Scoping - Admin Limited to Their Events

**Priority**: High | **Complexity**: Medium | **Effort**: 3-4 weeks  
**Depends on**: Backend-driven RBAC architecture (complete)

Admin access control for multi-tenant support. Large organizations can have multiple admins, each managing their own set of events without visibility into others' data.

**Business value**: Supports scaling to organizational deployments; prevents accidental cross-event contamination.

**Key scenarios**:

- Global admins see all events (current behavior)
- Event-scoped admins see only assigned events
- Assignment managed by super-admin
- Event-scoped admins cannot create unscoped events

---

### 8.2 Asynchronous CSV Export for Large Registrations

**Priority**: Medium | **Complexity**: Medium | **Effort**: 2-3 weeks  
**Depends on**: Current synchronous export (complete); async job queue infrastructure needed

Background job processing for CSV exports. Instead of blocking the UI, exports are queued and delivered via background processing.

**Business value**: Enables exporting 10,000+ registrations without timeout; better UX for large datasets; reduces server load spikes.

**Key scenarios**:

- Export queued asynchronously
- Export status shown in "Exports" section
- Email notification when ready
- Exports expire after 7 days (auto-cleanup)
- Progress bar for in-progress exports

---

### 8.3 Analytics Dashboard and Reporting

**Priority**: High | **Complexity**: High | **Effort**: 4-5 weeks  
**Depends on**: Data collection baseline; aggregation functions

Cross-platform business intelligence dashboard showing registration trends, completion rates, demographic breakdowns, custom report builder, and anomalies (beyond existing domain-specific dashboards for attendance, members, services, and notifications).

**Business value**: Enables data-driven event planning and ROI analysis; identifies registration bottlenecks; early warning system for low registration.

**Key scenarios**:

- Main dashboard with key metrics (total, rate, status breakdown)
- Event-specific analytics (registrations by day, field responses)
- Custom report builder
- Scheduled reports (weekly/monthly email)
- Export as PDF/Excel
- Anomaly alerts (sudden registration drops)

---

### 8.5 Role-Based Field Visibility

**Priority**: Medium | **Complexity**: Medium-High | **Effort**: 3-4 weeks  
**Depends on**: Dynamic field system & conditional visibility (complete); member roles (complete)

Configure registration fields to show/hide based on member role (distinct from field-to-field conditional visibility and option capacity by role). Different member types see different forms for the same event.

**Business value**: Customized registration flows for different participant types; reduces cognitive load (members see only relevant fields); supports complex event scenarios.

**Key scenarios**:

- Configure field visibility by role
- Member sees only role-appropriate fields
- Responses collected per role
- Admin sees all responses with role context
- Export includes role information for reference

---

### 8.7 Combined Registrations View

**Priority**: Low | **Complexity**: Medium | **Effort**: 2-3 hours  
**Depends on**: Current separate member and public registration pages (complete)

Unified registration list combining member registrations and public guest registrations on a single admin page.

**Business value**: Reduces navigation friction; single source of truth for total event attendance; simplifies search/filtering across registration types.

**Key scenarios**:

- Admin navigates to Registrations page and sees all attendees sorted by name
- Can search across all attendees (members and guests)
- Clicking a row opens the appropriate detail page based on type
- Infinite scroll works correctly across combined dataset
- Export includes both registration types with type indicators

---

## Recently Graduated to Implemented Features

- **Member Import - Bulk CSV Upload** (formerly 8.4): Now documented in [6.5-import-members-csv.feature](../6-admin-members/6.5-import-members-csv.feature).
- **Event-Day Attendance Tracking** (formerly 8.6): Now documented in [8-event-day-attendance-tracking/](../8-event-day-attendance-tracking/).

---

## Dependencies and Blockers

### Architectural Requirements

- Async job queue & storage lifecycle for large exports (8.2)
- Cross-event data aggregation pipeline for BI analytics (8.3)
- Event-scoped RBAC policy extensions (8.1)

### Data/Database

- Aggregated metrics views/tables for cross-event analytics (8.3)
- Export job tracking table (8.2)

_(Note: Backend-driven RBAC role management, immutable admin audit logging, and drag-and-drop CSV imports are already complete.)_

---

## How to Propose New Features

1. Check existing features (`docs/features/`) and the future list
2. Write the feature using Gherkin format (see [../README.md](../README.md) for template)
3. Include business value, priority justification, dependencies, and estimated effort
4. Submit for review with product/stakeholder alignment
5. Add to `future/` once approved

---

**Last Updated**: 2026-12-27
