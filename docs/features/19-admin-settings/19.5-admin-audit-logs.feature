Feature: Immutable Admin Audit Logs
  As a Super Admin
  I want to search, filter, inspect, correlate, and export an immutable trail of administrative actions
  So that I can maintain accountability, investigate operational changes, and review security-sensitive activity

  Context: Business Rules
    - Access to Admin Audit Logs is strictly exclusive to Super Admin users; all other users and administrators are redirected to the Not Found page
    - Audit log entries are immutable and recorded automatically by the system; no user can edit or delete audit log records
    - The audit log list uses infinite scroll pagination to load historical records smoothly in batches
    - Administrators can filter audit logs using:
      - Debounced keyword search across log summaries and metadata
      - Dynamic facet filters for Resource Type, Action, and Actor
      - Source filter distinguishing Automatic Data Triggers, Application Actions, Scheduled Jobs, and System operations
      - Date range presets: Last 24 Hours, Last 7 Days, Last 30 Days, and All Time
      - Request correlation filter to isolate every audit entry produced by a single multi-step operation
    - Selecting an audit log entry opens a detail modal showing full actor context, timestamp, source, correlation reference, and field-level before-and-after change diffs
    - Super Admins can export the currently filtered audit log view as a timestamped CSV file

  Scenario: Super Admin browses and searches immutable audit logs with infinite scroll
    Given I am signed in as a Super Admin
    When I navigate to Settings → Audit Logs
    Then I see the most recent batch of audit log entries with timestamp, actor, action, resource type, and source
    When I scroll toward the bottom of the list
    Then additional older audit entries load automatically
    When I type a keyword into the search field and pause briefly
    Then the list resets and displays only audit log entries matching my search term

  Scenario: Super Admin narrows results with dynamic facets, source filter, and date presets
    Given I am viewing the Admin Audit Logs page
    When I select a date preset such as "Last 7 Days"
    And I choose a Resource Type, Action, and Actor from the dynamic facet filters
    And I filter by Source such as "Application Action" or "Scheduled Job"
    Then the audit log list refreshes to display only entries matching all active filters

  Scenario: Super Admin inspects field-level change diffs in the detail modal
    Given I am viewing the Admin Audit Logs list
    When I select an audit log entry representing an update action
    Then a detail modal opens displaying the actor, resource, source, timestamp, and request correlation reference
    And I see a field-level diff clearly comparing the previous values against the updated values

  Scenario: Super Admin correlates related entries from a single operation
    Given I am inspecting an audit log entry that shares a request correlation reference with related changes
    When I activate the request correlation filter for that entry
    Then the audit log list filters to show all audit events triggered together within that same operation

  Scenario: Super Admin exports filtered audit logs to CSV
    Given I have applied date and facet filters on the Admin Audit Logs page
    When I click "Export CSV"
    Then a timestamped CSV file containing the audit entries matching my active filters is downloaded to my device

  Scenario: Non-Super Admin cannot access Admin Audit Logs
    Given I am signed in as an Admin, SLOD, VMT, IMT, Kiosk, or standard member
    When I attempt to navigate directly to the Audit Logs page
    Then I am redirected to the Not Found page
