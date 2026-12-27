Feature: Archive Event
  As an admin
  I want to archive a published event and restore it to draft if needed
  So that completed or inactive events are removed from public view while preserving all historical data

  Context: Business Rules
    - Only Published events can be archived; Draft events can be deleted directly instead
    - Archiving requires confirmation before taking effect
    - Archived events are immediately hidden from the Welcome Hub and public registration routes
    - Archived events show an "Archived" badge on the Events list and are read-only for editing and registration status changes
    - All historical data (registrations, field configurations, attendance records, and audit trail) is preserved when an event is archived
    - Archiving is reversible: an Archived event can be restored back to Draft using "Restore to Draft"

  Scenario: Archive a published event with confirmation
    Given I am viewing a Published event
    When I click "Archive Event"
    Then a confirmation dialog appears asking me to confirm archiving
    When I confirm the archive action
    Then the event status changes to Archived
    And I see a confirmation message

  Scenario: Cancel archive operation
    Given the archive confirmation dialog is open
    When I click "Cancel"
    Then the dialog closes and the event remains Published

  Scenario: Archived event disappears from public view
    Given I have archived an event
    When a public visitor visits the Welcome Hub homepage
    Then the archived event does not appear in Available Now, Upcoming Events, or Past Events
    And public visitors cannot open its registration flow

  Scenario: Archived event preserves historical data in read-only mode
    Given an event is Archived and has existing registrations
    When I view the event's registrations and fields
    Then all registrations, answers, and field configurations remain intact and readable
    And status-changing actions like Cancel and Reactivate are disabled

  Scenario: Restore an archived event back to Draft
    Given an event is in Archived status
    When I click "Restore to Draft" and confirm
    Then the event status changes from Archived to Draft
    And the event becomes editable again while remaining hidden from the public until republished

  Scenario: Draft event cannot be archived
    Given an event is in Draft status
    When I view its available actions
    Then the "Archive" action is not available
    And I can delete the draft event instead if it is no longer needed
