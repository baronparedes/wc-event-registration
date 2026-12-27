Feature: Edit Event Details
  As an admin
  I want to update event details, settings, and status after creation
  So that I can refine draft events, adjust live events safely, or revert published events to draft

  Context: Business Rules
    - Draft and Published events can be edited; Archived events are read-only until restored to Draft
    - Editable details include title, description, location, event dates, registration dates, cover photo, duplicate policy, public registration access, allow name lookup, and confirmation email preference
    - The event slug remains immutable after creation to protect shared links
    - Published events display a notice warning that edits will immediately affect the live event
    - Saving edits to a Published event requires confirming via a save confirmation dialog
    - Published events can be reverted back to Draft using "Restore to Draft"
    - Date validation rules apply whenever dates are provided (start before end; registration open before close)
    - Existing registrations remain intact when event details are updated

  Scenario: Edit a draft event without a confirmation dialog
    Given I am editing an event in Draft status
    When I update the title, description, location, or dates
    And I click "Save Changes"
    Then the changes are saved immediately without requiring an extra confirmation dialog
    And I see a success message

  Scenario: Update duplicate policy on an existing event
    Given I am editing an existing event
    When I change the duplicate policy (for example, from Allow Update to Allow Multiple with Update)
    And I save my changes
    Then the updated duplicate policy is saved and applied to future registrations

  Scenario: Edit a published event with save confirmation dialog
    Given I am editing an event in Published status
    When the edit page loads
    Then I see a warning notice that the event is live
    When I modify event details and click "Save Changes"
    Then a save confirmation dialog appears asking me to confirm updating a published event
    When I confirm in the dialog
    Then the changes are saved and reflected immediately on the live event

  Scenario: Cancel saving changes to a published event from the confirmation dialog
    Given I modified a published event and clicked "Save Changes"
    And the save confirmation dialog is open
    When I click "Cancel"
    Then the dialog closes and my changes are not yet saved
    And I can continue editing or discard changes

  Scenario: Restore a published event back to Draft
    Given I am viewing or editing a Published event
    When I click "Restore to Draft" and confirm
    Then the event status changes back to Draft
    And the event is removed from public visibility until published again

  Scenario: Slug remains read-only when editing
    Given I am editing an existing event
    When I inspect the Slug field
    Then the Slug field is read-only and cannot be changed

  Scenario: Fail to save with invalid date range
    Given I am editing an event
    When I set the end date before the start date or registration close before registration open
    And I attempt to save
    Then I see a validation error explaining the invalid date range
    And the changes are not saved

  Scenario: Archived event cannot be edited directly
    Given an event is in Archived status
    When I open the event page
    Then editing controls are disabled
    And I must restore the event to Draft first if I need to make changes
