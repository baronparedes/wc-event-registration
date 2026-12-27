Feature: Duplicate Event
  As an admin
  I want to duplicate an existing event along with its registration fields and attendance configuration
  So that I can quickly set up recurring or similar events without rebuilding everything from scratch

  Context: Business Rules
    - Any existing event (Draft, Published, or Archived) can be duplicated from the Events list
    - Duplicating creates a brand-new event in Draft status so it is not immediately visible to the public
    - The admin provides a new Title and unique Slug for the duplicated event
    - Duplication clones:
      - Core event settings (description, location, access mode, duplicate policy, name lookup setting, confirmation email preference, and cover photo reference if applicable)
      - All configured registration fields (including field order, options, validation rules, conditional visibility, applicability, and role capacity allotments)
      - Attendance settings (attendance enabled toggle, timeslots, and check-in window settings)
      - All configured pre-event attendance fields
    - Historical registrations, public registrations, and event-day attendance check-ins from the original event are NOT copied

  Scenario: Successfully duplicate an event into a new draft
    Given an existing event has registration fields, attendance settings, and attendance fields configured
    When I click "Duplicate Event" on that event
    And I enter a new Title and unique Slug in the Duplicate Event dialog
    And I confirm duplication
    Then a new Draft event is created with the new Title and Slug
    And all event settings, registration fields, attendance settings, and attendance fields are cloned into the new draft
    And the new draft has zero registrations and zero attendance check-ins

  Scenario: Duplicate an archived event to run a new edition
    Given a past event is in Archived status
    When I duplicate the archived event with a new Title and Slug
    Then a new editable Draft event is created with the cloned configuration
    And the original archived event remains untouched

  Scenario: Reject duplication when the new slug already exists
    Given I open the Duplicate Event dialog
    When I enter a Slug that is already used by another event and attempt to confirm
    Then I see a validation error stating the slug is already in use
    And the duplicate is not created until I provide a unique slug

  Scenario: Cancel event duplication
    Given the Duplicate Event dialog is open
    When I click "Cancel"
    Then the dialog closes and no new event is created
