Feature: Member Workspace History Sub-Pages
  As an admin
  I want to view a member's Service Attendance, Event History, and Form Submissions from their member workspace
  So that I can audit an individual volunteer's engagement and drill into specific records

  Context: Business Rules
    - From any member's workspace, authorized admins can navigate across sub-pages: Member Profile, Service Attendance, Event History, and Form Submissions
    - Each history sub-page is permission-gated so only admins with the required viewing permissions can access it
    - Service Attendance displays the member's Sunday service attendance records and schedule alignment
    - Event History displays all events the member has registered for along with registration and attendance status, supporting drill-down into registration details
    - Form Submissions displays all dynamic form submissions made by the member, supporting drill-down to inspect submitted answers

  Scenario: View a member's Service Attendance history
    Given I am viewing a member's workspace with permission to view service attendance
    When I select the "Service Attendance" sub-navigation tab
    Then I see the member's historical Sunday service attendance logs
    And I can inspect which dates and slots they attended, missed, or were excused from

  Scenario: View and drill down into a member's Event History
    Given I am viewing a member's workspace with permission to view event registrations
    When I select the "Event History" sub-navigation tab
    Then I see a list of events the member has registered for with their registration status and dates
    When I select a specific event registration entry
    Then I can drill down to view the full registration details and responses

  Scenario: View and drill down into a member's Form Submissions
    Given I am viewing a member's workspace with permission to view form submissions
    When I select the "Form Submissions" sub-navigation tab
    Then I see a list of forms submitted by the member with submission dates and status
    When I select a specific submission
    Then I can drill down to inspect all answers submitted for that form

  Scenario: History sub-pages respect admin permissions
    Given I am logged in as an admin role without permission to view a specific history domain (e.g., Form Submissions)
    When I view a member's workspace
    Then that restricted sub-page is hidden or inaccessible according to my role permissions

  Scenario: Empty state when member has no history records
    Given a newly created member has no service attendance, event registrations, or form submissions
    When I open each of those history sub-pages
    Then I see a clear empty state message indicating no records exist yet
