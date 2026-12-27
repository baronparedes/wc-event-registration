Feature: Public Self-Registration (Email-Based)
  As a public guest without a member ID
  I want to register for an open event using my contact details and email
  So that I can participate in events open to guests from my own device or a kiosk

  Context: Business Rules
    - Public self-registration is available for events configured as "Members + Public" or "Public Only"
    - The flow uses three steps: Step 1 (Attendee Info) -> Step 2 (Event Fields) -> Step 3 (Confirmation)
    - Duplicate checks run in Step 1 using the attendee's email for the event:
      - Block: Prevents advancing to Step 2 and displays a duplicate error inline on the Email field
      - Allow Update: Loads the guest's existing registration so they can review and update their responses in Step 2
      - Allow Multiple: Allows advancing to Step 2 to submit a new independent registration
      - Allow Multiple with Update: Loads existing registration context or allows updating matching entries in Step 2
    - Step 2 supports event-specific dynamic fields, conditional field visibility, and a Form Error Summary with jump-to-first-error
    - Proof-of-human verification and rate-limit protection apply to public self-registration
    - On "Members + Public" events, guests see a "Back to member registration" link; on "Public Only" events, this link is hidden
    - On Step 3, kiosk confirmation countdown automatically returns to the start screen after 30 seconds (or member registration on mixed events); before Step 3, kiosk inactivity timeout applies

  Scenario: Public guest completes registration successfully
    Given I am on the public self-registration page for an open event
    When I complete proof-of-human verification and enter valid attendee details in Step 1
    And I complete all required event fields in Step 2 and submit
    Then I see Step 3 confirmation with my registration details
    And on a kiosk session I see a 30-second countdown to reset

  Scenario: Duplicate email is blocked when duplicate policy is Block
    Given I am on Step 1 of public self-registration
    And the email I entered is already registered for this event
    And the event's duplicate policy is Block
    When I click Continue
    Then I remain on Step 1
    And I see an inline duplicate error message on the Email field
    And I cannot proceed to Step 2

  Scenario: Duplicate email loads existing responses when duplicate policy is Allow Update
    Given I am on Step 1 of public self-registration
    And the email I entered is already registered for this event
    And the event's duplicate policy is Allow Update
    When I click Continue
    Then I proceed to Step 2 with my existing registration loaded
    And I can update my responses and submit to save the changes

  Scenario: Duplicate email proceeds under Allow Multiple or Allow Multiple with Update
    Given I am on Step 1 of public self-registration
    And the email I entered is already registered for this event
    And the event's duplicate policy is Allow Multiple or Allow Multiple with Update
    When I click Continue
    Then I proceed to Step 2
    And I can submit another registration or update a matching registration according to the event's policy

  Scenario: Conditional visibility and Form Error Summary in Step 2
    Given I am on Step 2 of public self-registration
    And the event has conditional fields and required fields
    When I select a trigger answer
    Then dependent fields appear and hidden fields are not required
    When I attempt to submit with missing or invalid visible fields
    Then a Form Error Summary lists all errors and lets me jump to the first invalid field

  Scenario: Public-only event hides Back to member registration link
    Given the event is configured as Public Only
    When I view the public self-registration page
    Then the "Back to member registration" link is hidden

  Scenario: Mixed event displays Back to member registration link
    Given the event is configured as Members + Public
    When I view the public self-registration page
    Then I see a "Back to member registration" link to switch back to member lookup

  Scenario: Proof-of-human verification and rate limiting protect public registration
    Given I am submitting public self-registration
    When I fail proof-of-human verification or exceed the rate limit
    Then the request is blocked with a clear error message
    And I must complete verification or wait before trying again

  Scenario: Step 3 kiosk confirmation auto-returns after 30 seconds
    Given I completed public self-registration on Step 3
    When 30 seconds pass without interaction
    Then the confirmation resets automatically so the terminal is ready for the next attendee