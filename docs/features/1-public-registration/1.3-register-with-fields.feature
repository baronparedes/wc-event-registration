Feature: Register for Event with Dynamic Fields
  As a member or public attendee
  I want to complete event-specific registration fields and confirm my registration
  So that the event organizer receives all required details accurately

  Context: Business Rules
    - Event access modes determine who can register and which flow is used:
      - Members Only: Only verified members can register
      - Members + Public: Both members and public guests can register
      - Public Only: Visitors arriving at the member registration flow are automatically redirected to the public self-registration flow
    - Registration form fields are configured per event and may include conditional visibility rules that show or hide fields based on another field's answer
    - Hidden conditional fields are excluded from required validation
    - Required fields must be completed with valid values; optional fields may be left blank
    - When validation fails, a Form Error Summary banner lists all issues and lets the user jump directly to the first invalid field
    - Four duplicate policies govern repeat registrations:
      - Block: Rejects duplicate registrations
      - Allow Update: Overwrites the member's existing registration and marks status as "Updated"
      - Allow Multiple: Creates a new independent registration with status "Submitted"
      - Allow Multiple with Update: Uses configured compound uniqueness fields (unique key components) to update a matching existing registration or create a new one when the combination is distinct
    - Zero-field events behave differently by session type:
      - Signed-in non-kiosk members remain on Step 2 and must explicitly click "Confirm Registration"
      - Unauthenticated and kiosk sessions auto-submit once verified
    - Proof-of-human verification and rate-limit protection apply to unauthenticated and kiosk submissions
    - There is no separate pre-submit review/preview step; Step 2 directly submits the registration to Step 3 (Complete)

  Scenario: Complete registration with all required dynamic fields
    Given I have completed member lookup and am on Step 2 (Confirm)
    And the event has configured registration fields
    When I fill in all required fields with valid data
    And I click to submit my registration
    Then my registration is saved
    And I advance directly to Step 3 (Complete) with my confirmation details and "Submitted" status

  Scenario: Conditional field appears and hides dynamically
    Given an event field is configured to appear only when another field equals a specific answer
    When I select the trigger answer on the registration form
    Then the dependent field becomes visible and active for input
    When I change the answer to a different option
    Then the dependent field is hidden and is not required for submission

  Scenario: Form Error Summary lists validation errors and jumps to first error
    Given I am on Step 2 (Confirm) with multiple required or validated fields
    When I leave required fields blank or enter invalid values and attempt to submit
    Then registration does not submit
    And a Form Error Summary banner appears listing the validation issues
    And I can click to jump directly to the first field with an error

  Scenario: Update existing registration under Allow Update policy
    Given I previously registered for this event
    And the event's duplicate policy is Allow Update
    When I modify my responses in Step 2 and submit
    Then my existing registration is updated with the new responses
    And my confirmation displays status "Updated"

  Scenario: Submit another independent registration under Allow Multiple policy
    Given I previously registered for this event
    And the event's duplicate policy is Allow Multiple
    When I submit a new set of responses in Step 2
    Then a new independent registration is created with status "Submitted"
    And my previous registration remains unchanged

  Scenario: Upsert by compound uniqueness scope under Allow Multiple with Update policy
    Given an event uses Allow Multiple with Update with a configured unique key field (such as child name or session)
    And I previously registered with value "Session A"
    When I submit again with "Session A" and updated details
    Then my existing "Session A" registration is updated
    When I submit again with "Session B"
    Then a separate new registration is created for "Session B"

  Scenario: Public-only event redirects to public self-registration
    Given an event is configured with Public Only access
    When I open the member registration link for that event
    Then I am automatically redirected to the public self-registration page

  Scenario: Zero-field event requires explicit confirmation for signed-in members
    Given an event has no dynamic registration fields configured
    And I am signed in as a non-kiosk member
    When auto-lookup advances me to Step 2 (Confirm)
    Then my registration is not submitted automatically
    And I see my verified details and a "Confirm Registration" button
    When I click "Confirm Registration"
    Then my registration is saved and I advance to Step 3 (Complete)

  Scenario: Zero-field event auto-submits for kiosk and unauthenticated sessions
    Given an event has no dynamic registration fields configured
    And I am registering from an unauthenticated browser or kiosk session
    When I complete member lookup in Step 1
    Then the registration is submitted automatically without requiring an extra confirmation click
    And I advance to Step 3 (Complete)

  Scenario: Submission blocked by rate limit or failed proof-of-human verification
    Given I am registering from an unauthenticated or kiosk session
    When I exceed the submission rate limit or fail proof-of-human verification
    Then submission is rejected with a clear error message
    And I must resolve verification or wait before trying again
