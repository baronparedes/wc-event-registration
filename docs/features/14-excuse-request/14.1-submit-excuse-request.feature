Feature: Submit Excuse Request
  As a volunteer
  I want to submit an excuse request when I cannot attend a scheduled Sunday service
  So that I can inform coordinators and team leaders in advance and help them plan coverage

  Context: Business Rules
    - The process operates as a three-step wizard: Identify (Step 1) -> Confirm Profile (Step 2) -> Excuse Details (Step 3)
    - If a regular member is signed in, their member profile is auto-detected and advances directly to Step 2
    - Auto-lookup is disabled for kiosk accounts so shared kiosk stations always start at Step 1 for each walk-in volunteer
    - Unauthenticated volunteers must identify themselves via Member Lookup and complete proof-of-human verification
    - Available Sunday dates and service slots are filtered based on the volunteer's actual Sunday commitments (commitment-aware filtering)
    - The Sunday date cannot be more than 3 days in the past or 6 months in the future
    - The volunteer must select one or more committed service slots and provide a required reason (up to 500 characters)
    - Step 3 displays a Sunday Staffing Forecast panel showing expected coverage impact for the selected Sunday and slots
    - Submitting displays a pre-submit confirmation dialog summarizing the excuse details and staffing impact before finalizing
    - If validation fails, a Form Error Summary lists all issues and allows jumping directly to the first invalid field
    - After submission, a confirmation screen displays the recorded details with "Submit Another" and "Go Home" actions

  Scenario: Signed-in volunteer submits an excuse request with staffing forecast and confirmation
    Given I am a signed-in volunteer (not a kiosk account)
    When I visit the excuse request page
    Then I am automatically verified and advance directly to Step 2 to confirm my profile details
    When I confirm my profile and proceed to Step 3
    Then only upcoming Sundays and service slots matching my commitments are available to select
    When I select a committed Sunday date and one or more committed service slots
    Then the Sunday Staffing Forecast panel updates to show coverage impact for those slots
    When I enter a reason for my absence (up to 500 characters) and click Submit
    Then a pre-submit confirmation dialog appears summarizing my selected Sunday, slots, and reason
    When I confirm submission
    Then my excuse request is saved
    And I see a confirmation screen with my name, date, excused slots, reason, and "Submit Another" and "Go Home" actions

  Scenario: Unauthenticated volunteer completes proof-of-human verification and submits
    Given I am not signed in
    When I visit the excuse request page
    Then I see Step 1 to identify myself along with proof-of-human verification
    When I complete proof-of-human verification and submit my Member ID lookup
    Then I proceed to Step 2 to confirm my profile details
    When I confirm my profile, complete Step 3 details, and confirm in the pre-submit dialog
    Then my excuse request is saved and the confirmation screen is displayed

  Scenario: Kiosk account always starts at Step 1 without auto-lookup
    Given I am signed in using a kiosk account
    When I visit the excuse request page
    Then auto-lookup is disabled and Step 1 is displayed so any volunteer can look up their own profile

  Scenario: Validation errors display Form Error Summary with jump-to-first-error
    Given I am on Step 3 of the excuse request wizard
    When I leave the service slots unselected, leave the reason empty, or exceed the 500-character reason limit
    And I click Submit
    Then a Form Error Summary banner appears listing each validation error
    And clicking an error or jump action scrolls and focuses the first invalid field
    And the excuse request is not submitted until all errors are fixed

  Scenario: Submit Another or Go Home after completion
    Given I have successfully submitted an excuse request and am viewing the confirmation screen
    When I click "Submit Another"
    Then the wizard resets so another excuse request can be filed
    When I instead click "Go Home"
    Then I am navigated back to the homepage

  Scenario: Navigate back to identify a different member
    Given I am not signed in and have completed Step 1 (Identify)
    When I am on Step 2 (Confirm Profile) and click "Scan Another Member"
    Then I am returned to Step 1 to enter a different Member ID
