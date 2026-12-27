Feature: Commitment Dashboard, Service Attendance Data, and Attendance Migration
  As an administrator
  I want to evaluate quarterly volunteer commitment scores, browse raw service attendance logs, and migrate historical attendance CSVs
  So that I can recognize faithful volunteers, audit attendance records, and import legacy seat-layout attendance data accurately

  Context: Business Rules
    - The Commitment Dashboard evaluates volunteer commitment performance by period: Q1, Q2, Q3, Q4, or Year-to-Date (YTD)
    - Commitment scoring displays a transparent breakdown of attended commitments, excused absences, unexcused misses, and walk-in service contributions
    - The Commitment Dashboard highlights Top Volunteers, supports sorting across commitment metrics, and allows exporting results to CSV
    - Service Attendance Data displays raw attendance logs grouped by Sunday date with filters (such as time slot, role, and search) and CSV export
    - Service Attendance Migration allows authorized admins to upload historical attendance CSV files, map seat layouts and time slots, preview parsed records, and ingest validated attendance data

  Scenario: View Commitment Dashboard by quarter or YTD
    Given I am logged in as an administrator on the Commitment Dashboard
    When I select a reporting period such as "Q1", "Q2", "Q3", "Q4", or "YTD"
    Then I see the Top Volunteers highlight section
    And I see each volunteer's commitment scoring breakdown
    When I sort the list by commitment score or attendance metrics
    Then the volunteer list reorders accordingly

  Scenario: Export Commitment Dashboard results to CSV
    Given I am viewing the Commitment Dashboard for a chosen period
    When I click "Export CSV"
    Then a CSV report of the commitment standings and scoring metrics is downloaded

  Scenario: Browse, filter, and export Service Attendance Data
    Given I am on the Service Attendance Data page
    When the page loads
    Then I see attendance records grouped chronologically by Sunday date
    When I filter by time slot, role, or search for a volunteer
    Then only matching attendance records remain visible
    When I click "Export CSV"
    Then a CSV file of the filtered service attendance logs is downloaded

  Scenario: Migrate historical service attendance via CSV and seat layout mapping
    Given I am an authorized administrator on the Service Attendance Migration page
    When I upload a historical attendance CSV file
    And I map the CSV columns and seat layout assignments to the corresponding service date and time slots
    Then I see a preview of matched volunteers, seat mappings, and any validation warnings
    When I confirm and run the migration
    Then the historical attendance records are ingested and become visible in Service Attendance Data

  Scenario: Invalid or unmapped rows are flagged before migration
    Given I upload a migration CSV containing unrecognized member identifiers or invalid seat references
    When the system validates the file
    Then the problematic rows are clearly flagged in the preview before ingestion
    And I can resolve or exclude invalid rows before committing
