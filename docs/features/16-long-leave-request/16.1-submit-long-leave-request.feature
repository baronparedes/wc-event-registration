Feature: Submit Long Leave Request
  As a volunteer
  I want to submit a request for an extended absence across consecutive Sundays
  So that ministry leaders and OICs can review my leave and plan volunteer coverage appropriately

  Context: Business Rules
    - The wizard contains three steps: 1) Identify, 2) Confirm Profile, 3) Long Leave Details
    - Authenticated members with a linked profile skip Step 1 via auto-lookup and proceed directly to Step 2
    - Auto-lookup is disabled for kiosk accounts so shared kiosk stations always start at Step 1
    - Unauthenticated volunteers look up their profile in Step 1 before confirming in Step 2
    - Start date and end date must both fall on a Sunday
    - The minimum leave duration is governed by a configurable minimum duration policy (defaulting to 4 weeks / 28 days); selecting a start date automatically advances the end date to satisfy the minimum duration
    - A reason for the long leave is REQUIRED (up to 500 characters)
    - The system blocks submitting a long leave request whose date range overlaps an existing pending or approved long leave for the same volunteer
    - If validation fails, a Form Error Summary displays all errors clearly before submission
    - Upon submission, relevant OICs are notified, and the request enters the Unified Approvals workflow for SLOD or Admin review

  Scenario: Authenticated volunteer submits a valid long leave request
    Given I am an authenticated volunteer with a linked member profile (not a kiosk account)
    When I visit the long leave request page
    Then I automatically skip Step 1 and proceed directly to Step 2 to confirm my profile details
    When I confirm my profile and proceed to Step 3 (Long Leave Details)
    And I select an upcoming Sunday as my start date
    Then the end date automatically advances to a Sunday meeting the configured minimum duration policy (default 4 weeks / 28 days)
    When I enter a required reason for my leave (up to 500 characters) and submit the request
    Then my long leave request is recorded with pending approval status
    And designated OICs are notified of the submitted long leave
    And the request becomes available for SLOD or Admin review in the Approvals workspace
    And I see a confirmation message

  Scenario: Unauthenticated volunteer looks up profile and submits a long leave request
    Given I am an unauthenticated volunteer
    When I visit the long leave request page
    And I complete member lookup in Step 1 and confirm my profile in Step 2
    Then I proceed to Step 3 (Long Leave Details)
    When I select valid Sunday start and end dates meeting the minimum duration policy, provide a required reason, and submit
    Then my long leave request is recorded and I see a confirmation message

  Scenario: Kiosk account starts at Step 1 without auto-lookup
    Given I am signed in using a kiosk account
    When I visit the long leave request page
    Then auto-lookup is disabled and Step 1 is displayed for walk-in member lookup

  Scenario: Validation blocks missing reason, non-Sunday dates, or insufficient duration
    Given I am on Step 3 (Long Leave Details)
    When I leave the reason blank, exceed 500 characters, or choose an end date shorter than the configured minimum duration policy
    And I attempt to submit the request
    Then a Form Error Summary lists each validation error
    And the request is not submitted until all errors are corrected

  Scenario: System blocks overlapping pending or approved long leave requests
    Given I already have a pending or approved long leave covering upcoming Sundays
    When I attempt to submit a new long leave request with dates overlapping that existing leave
    Then the submission is blocked with a clear message explaining the overlapping leave conflict
    And no duplicate or overlapping long leave request is created
