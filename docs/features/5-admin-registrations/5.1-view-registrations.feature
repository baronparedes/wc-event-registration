Feature: View Event Registrations
  As an admin
  I want to view, search, and monitor all member registrations for an event in real time
  So that I can track sign-ups, manage individual records, and jump quickly to related tools

  Context: Business Rules
    - Registrations list displays all member registrations for a single event regardless of status (Submitted, Updated, Cancelled)
    - Each entry displays member avatar, Member ID, Name, Email, Role, Category, Status, Submitted date, and contextual actions
    - Infinite scroll automatically loads additional registrations as the admin scrolls down (no page-number buttons or page-size dropdowns)
    - Realtime updates automatically refresh the list when new registrations are submitted or existing registrations change
    - Debounced search filters registrations by member name, member ID, email, or role
    - Row actions are status-based: View plus Cancel for active registrations, or View plus Reactivate for cancelled registrations
    - If the event is archived, status-changing actions (Cancel and Reactivate) are disabled while View remains enabled
    - Top-level actions and navigation from this view include:
      - Export as CSV
      - Upload CSV (bulk upload member registrations)
      - Copy Names / View Names (standalone names view)
      - Unregistered Members report
      - Public Registrations list

  Scenario: View member registrations with infinite scroll
    Given I am on an event's Member Registrations page
    And there are more registrations than fit in the initial batch
    When the page loads
    Then I see the initial batch of registrations with member details, status, submitted date, and actions
    When I scroll to the bottom of the list
    Then the next batch of registrations loads automatically without page-number buttons

  Scenario: List refreshes automatically on realtime registration activity
    Given I am viewing an open event's Member Registrations page
    When a member submits a new registration or updates an existing one
    Then the registrations list automatically refreshes in real time to reflect the change

  Scenario: Search registrations by name, member ID, email, or role
    Given I am viewing the Member Registrations list
    When I enter a member's name, member ID, email, or role in the search bar
    Then after a brief debounce, the list filters to matching registrations
    And clearing the search restores the full list

  Scenario: Access companion tools from Member Registrations
    Given I am on an event's Member Registrations page
    When I look at the page actions and navigation
    Then I can export registrations as CSV
    And I can open Upload CSV to bulk import registrations
    And I can open Copy Names or navigate to the standalone View Names page
    And I can navigate to Unregistered Members or Public Registrations

  Scenario: Status-based actions for active, cancelled, and archived events
    Given an event has both active and cancelled registrations
    When the event is Published
    Then active rows show View and Cancel actions while cancelled rows show View and Reactivate actions
    When the event is Archived
    Then Cancel and Reactivate actions are disabled while View remains available

  Scenario: Empty state when no registrations exist
    Given an event has no member registrations yet
    When I open the Member Registrations page
    Then I see an empty state message indicating there are no registrations yet
