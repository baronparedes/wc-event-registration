Feature: Three-Step Registration Wizard and Kiosk Timers
  As a member or kiosk attendee
  I want to complete registration through a clear three-step wizard with automatic kiosk reset protection
  So that registration is fast, guided, and safe for shared terminals while remaining comfortable for signed-in members

  Context: Business Rules
    - The three-step wizard (Step 1: Scan -> Step 2: Confirm -> Step 3: Complete) is the single, unified registration flow for all events
    - Step 1 (Scan): Member lookup by ID or name (or automatic verification for signed-in non-kiosk members)
    - Step 2 (Confirm): Review verified identity, complete any event-specific registration fields, and submit
    - Step 3 (Complete): View registration confirmation details and status
    - Users can navigate back from Step 2 to Step 1 to look up a different member (when using manual lookup)
    - Kiosk and unauthenticated sessions enforce automatic reset timers to protect shared devices:
      - Inactivity timer during active steps resets the wizard back to Step 1 after a period of no interaction
      - Confirmation countdown timer on Step 3 automatically resets the wizard back to Step 1 so the next attendee can register immediately
    - Signed-in non-kiosk member sessions have both inactivity and confirmation auto-reset timers disabled so members can take their time reviewing details and confirmation

  Scenario: Progress through the three-step registration wizard
    Given I am registering for an open event as an unauthenticated or kiosk user
    When I complete member lookup in Step 1 (Scan)
    Then I advance to Step 2 (Confirm) showing my verified profile and event fields
    When I complete required fields and submit
    Then I advance to Step 3 (Complete) showing my registration confirmation

  Scenario: Navigate back from Step 2 to Step 1
    Given I am on Step 2 (Confirm) after a manual member lookup
    When I choose to go back to Step 1 (Scan)
    Then I return to Step 1 to look up a different member

  Scenario: Kiosk confirmation screen auto-resets after countdown
    Given I completed registration on a kiosk or unauthenticated session
    And I am viewing Step 3 (Complete)
    Then I see a visible countdown indicating the screen will reset for the next attendee
    When the countdown reaches zero
    Then the wizard automatically resets to Step 1 (Scan) with previous attendee data cleared

  Scenario: Kiosk session auto-resets after inactivity on Step 2
    Given I am on Step 2 (Confirm) in a kiosk or unauthenticated session
    When I leave the screen idle until the inactivity timeout expires
    Then the wizard automatically resets to Step 1 (Scan)
    And entered form data is cleared for privacy

  Scenario: Timers are disabled for signed-in non-kiosk members
    Given I am signed in as a non-kiosk member
    When I am on Step 2 (Confirm) or Step 3 (Complete)
    Then no inactivity reset timer or confirmation auto-reset countdown runs
    And I remain on my current step until I choose to navigate away
