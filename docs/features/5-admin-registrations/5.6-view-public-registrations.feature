Feature: View Public Registrations
  As an admin
  I want to view, search, and manage public self-registrations for an event in real time
  So that I can monitor guest attendees separately from registered members

  Context: Business Rules
    - Public self-registrations are displayed on a dedicated page scoped to one event
    - Each entry shows source, attendee name, email, phone, status, submitted date, and contextual actions
    - Infinite scroll automatically loads additional public registrations as the admin scrolls down
    - Realtime updates automatically refresh the list when guests register or update their submissions
    - Debounced search filters public registrations by attendee name or email
    - Row actions include View and status-based action (Cancel for active, Reactivate for cancelled); status-changing actions are disabled when the event is archived
    - Page actions include Upload CSV (bulk upload public registrations) and a link to switch back to Member Registrations

  Scenario: View public registrations with infinite scroll
    Given I am on an event's Public Registrations page
    And there are more public registrations than fit in the initial batch
    When the page loads
    Then I see public self-registrations with source, attendee details, status, submitted date, and actions
    When I scroll to the bottom of the list
    Then the next batch of public registrations loads automatically

  Scenario: Public registrations list updates in real time
    Given I am viewing an open event's Public Registrations page
    When a guest submits a new public self-registration
    Then the list refreshes automatically to display the new entry

  Scenario: Search public registrations by name or email
    Given I am viewing public registrations
    When I enter part of an attendee's name or email in the search bar
    Then after a brief debounce, the list filters to matching public registrations
    And clearing the search restores the full list

  Scenario: Access Upload CSV and switch to Member Registrations
    Given I am on the Public Registrations page
    When I look at the page actions
    Then I can open Upload CSV to bulk import public registrations
    And I can click "View Member Registrations" to switch to the member registrations list

  Scenario: Archived event disables status changes
    Given the event is Archived
    When I view the Public Registrations page
    Then I can still view all public registrations and their details
    And Cancel and Reactivate actions are disabled