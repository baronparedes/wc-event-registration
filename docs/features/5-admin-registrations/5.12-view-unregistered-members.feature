Feature: View and Export Unregistered Members
  As an admin
  I want to view which members have not yet registered for an event and export the complete list as CSV
  So that I can follow up with unregistered members and track event outreach

  Context: Business Rules
    - The Unregistered Members page is scoped to a single event and accessible from the event's Member Registrations page
    - The list includes active members who do not have an active registration for the event (members whose only registration was cancelled appear as unregistered)
    - Admins can search unregistered members by name, member ID, email, or role with debounced filtering
    - Infinite scroll automatically loads additional unregistered members as the admin scrolls down
    - CSV export from the Unregistered Members page ALWAYS exports the full event-level set of unregistered members, independent of active search filters or infinite scroll position
    - Each row displays member avatar, Member ID, Name, Email, Role, and Category

  Scenario: View unregistered members for an event
    Given an event has some registered members and some members who have not registered
    When I navigate to the event's Unregistered Members page
    Then I see only members who do not currently have an active registration for that event
    And members who have already registered do not appear in the list

  Scenario: Search and scroll through unregistered members
    Given many members have not registered for an event
    When I scroll to the bottom of the Unregistered Members list
    Then additional unregistered members load automatically via infinite scroll
    When I type a member's name, member ID, email, or role into the search bar
    Then the list filters to matching unregistered members

  Scenario: Export full event-level unregistered members CSV regardless of search or scroll
    Given an event has 150 unregistered members
    And I have filtered the view to a search term showing only 5 rows
    When I click "Export as CSV"
    Then the downloaded CSV contains all 150 unregistered members for the event
    And the export scope is unaffected by my active search filter or scroll position

  Scenario: Member with cancelled registration appears in unregistered list
    Given a member previously registered for the event and their registration was cancelled
    When I view the Unregistered Members page
    Then that member appears as unregistered

  Scenario: All members have registered
    Given every active member has registered for the event
    When I open the Unregistered Members page
    Then I see an empty state message indicating all members have registered
