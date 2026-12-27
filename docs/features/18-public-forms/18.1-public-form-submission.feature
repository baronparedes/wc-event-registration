Feature: Submit Public or Member Form
  As a member or public guest
  I want to fill out and submit a published dynamic form
  So that I can share requested information, update prior answers when allowed, or submit requests for approval

  Context: Business Rules
    - Forms have one of three target audiences: "Members Only", "Public Only", or "Members and Public"
    - Submission Window enforcement: published forms cannot be submitted before their opening date/time ("Submissions Not Open Yet") or after their closing date/time ("Submissions Closed")
    - Unpublished (Draft or Archived) or missing forms display a "Form Unavailable" state
    - Member Lookup Method controls how unauthenticated members identify themselves ("Both" RFID and Name, "RFID" only, or "Name" only)
    - Signed-in members on member-allowed forms automatically undergo profile verification (showing a "Verifying Profile" state) and advance directly to the Questions step unless they have already submitted and the duplicate policy applies
    - On "Members and Public" forms, unauthenticated users can switch between member and guest flows using "Fill out as Guest" and "I am a Member"
    - Guest submissions collect First Name, Last Name, Email, and an optional Phone Number
    - Unauthenticated respondents must complete proof-of-human verification before submitting
    - Duplicate policy governs repeat submissions per respondent:
      - Block: prevents submitting more than once
      - Allow Update: prefills previous answers and displays an "Update Submission" action
      - Allow Multiple: allows submitting additional independent responses
      - Allow Multiple with Update: allows submitting new responses or updating prior submissions
    - Validation errors on submission are grouped in a Form Error Summary alongside inline field errors
    - When a form requires approval, successful submission displays a "Pending Approval" confirmation state
    - Continuous RFID Kiosk Mode automatically resets inactive sessions and resets after confirmation on a timer; both auto-reset timers are disabled for signed-in members

  Scenario: Guest submits a Public Only form with optional phone number
    Given a published, open form is configured for "Public Only" audience
    When I navigate to the form submission page
    Then I see the guest information step requesting First Name, Last Name, Email, and optional Phone Number
    When I enter my guest details and proceed to Questions
    And I fill out all required dynamic fields, complete proof-of-human verification, and submit
    Then my submission is recorded and I see a confirmation message

  Scenario: Unauthenticated member submits a Members Only form using configured lookup method
    Given a published, open form is configured for "Members Only" audience with a specific Member Lookup Method ("Both", "RFID", or "Name")
    And I am not signed in
    When I navigate to the form submission page
    Then I see only the lookup input options permitted by the form's Member Lookup Method
    When I look up my profile and confirm my details
    And I fill out all required questions, complete proof-of-human verification, and submit
    Then my submission is recorded under my member profile and I see a confirmation message

  Scenario: Signed-in member auto-lookup advances directly to Questions
    Given a published, open form allows members ("Members Only" or "Members and Public")
    And I am signed into my member account and have not yet submitted this form
    When I navigate to the form submission page
    Then I see a "Verifying Profile" state instead of the manual member lookup input
    And once verified, I advance directly to the Questions step without needing proof-of-human verification
    When I complete the questions and submit
    Then my submission is recorded under my member profile

  Scenario: Switch between Member and Guest modes on a Members and Public form
    Given a published, open form is configured for "Members and Public" audience
    And I am not signed in
    When I navigate to the form submission page
    Then I see the member lookup step with a "Fill out as Guest" button
    When I click "Fill out as Guest"
    Then I see the guest information form (First Name, Last Name, Email, and optional Phone Number) with an "I am a Member" button
    When I click "I am a Member"
    Then I return to the member lookup step

  Scenario: Enforce Submission Window before open and after close
    Given a published form has a Submission Window configured
    When I navigate to the form before its opening date and time
    Then I see a "Submissions Not Open Yet" notice and cannot fill out or submit the form
    When I navigate to the form after its closing date and time
    Then I see a "Submissions Closed" notice and cannot fill out or submit the form

  Scenario: Enforce duplicate policies including Update Submission and multiple submissions
    Given a respondent has already submitted a form
    When the form's duplicate policy blocks duplicates
    Then the respondent is informed they have already submitted and cannot submit again
    When the form's duplicate policy allows updates
    Then the form prefills their previous answers and displays an "Update Submission" button to save changes
    When the form's duplicate policy allows multiple submissions (with or without update)
    Then the respondent can submit an additional response (and update existing ones when permitted)

  Scenario: Validation errors display in Form Error Summary
    Given I am on the Questions step of a form with required fields
    When I attempt to submit with missing or invalid answers
    Then a Form Error Summary banner lists the validation issues clearly alongside inline field errors
    And the submission is not sent until all errors are resolved

  Scenario: Form requiring approval shows Pending Approval confirmation
    Given a published form is configured to require approval
    When I complete and submit the form
    Then I see a confirmation state indicating that my submission is "Pending Approval"

  Scenario: Continuous RFID Kiosk Mode auto-reset timers
    Given a kiosk is running a member-allowed form in Continuous RFID Kiosk Mode for unauthenticated walk-ins
    When a session remains inactive past the inactivity threshold or after a submission confirmation is displayed
    Then the form automatically resets to the lookup step for the next person
    When a signed-in member accesses the same form on their own device
    Then both inactivity and confirmation auto-reset timers are disabled

  Scenario: Attempt to access an unpublished or missing form
    Given a form is in Draft or Archived status or does not exist
    When I navigate to its submission URL
    Then I see a "Form Unavailable" message and cannot view or submit any fields
