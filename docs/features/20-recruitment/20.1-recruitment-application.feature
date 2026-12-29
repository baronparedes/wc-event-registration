Feature: Welcome Center Recruitment Application Workflow
  As a prospective Welcome Center volunteer or authorized recruitment staff member
  I want to submit a recruitment application and track progress through a personalized tracking link
  So that candidates can complete all requirements to become deployed Welcome Center volunteers

  Context: Business Rules
    - Recruitment can be open or closed based on global recruitment settings.
    - Walk-in application submission is strictly restricted to authorized staff and kiosk accounts with Recruitment Submission permission.
    - Applications track a target ministry role (e.g., Usher, Prayer Coach, Backroom Support, IMT Support, VMT Support).
    - The recruitment pipeline consists of nine sequential steps:
      1. Registration and Biblical Survey
      2. Interview
      3. Orientation
      4. Observation (automatically skipped for IMT Support)
      5. Evaluation (automatically skipped for IMT Support and VMT Support)
      6. Prayer Coach Onboarding (required only for Prayer Coach candidates; automatically skipped for all other roles)
      7. CCF VMT Registration
      8. RFID Releasing and Service Commitments
      9. Deployment
    - DGroup Leader Endorsement:
      - An endorsement request is automatically dispatched to the applicant's DGroup Leader upon completing Step 1 (Registration).
      - Approved DGroup Leader endorsement gates Step 4 (Observation), Step 7 (CCF VMT Registration, including IMT Support candidates who skip Step 4), and Step 9 (Deployment), unless an authorized administrator completes an audited endorsement override on the leader's behalf.
    - Application Statuses:
      - An application can be in one of six statuses: Active, Archived, On Hold, Deployed, Declined, or Withdrawn.
    - Applicant Progress Tracking Portal:
      - Applicants monitor their live progress using a personalized magic tracking link issued for their application (no sign-in is required).
      - Visiting the progress tracking portal without a valid personalized tracking link prompts the visitor to open the link sent to them.
      - Magic tracking links expire automatically once an application is Deployed, Archived, or Withdrawn.
      - Deployed applicants visiting their expired tracking link are directed to open their Member Profile.
    - Inactive Member Full Reactivation Pre-Fill:
      - When an administrator initiates a Full Reactivation for a deactivated member, the walk-in application form opens with a "Member Reactivation Application" banner and pre-fills the member's existing personal, work, DGroup, and photo details.
    - Upon reaching the Deployed status, the applicant becomes an active Welcome Center volunteer with an assigned RFID and Sunday service commitments.

  Scenario: Authorized staff submits a walk-in recruitment application
    Given recruitment is open
    And I am signed in with an account that has Recruitment Submission permission
    When I complete the walk-in registration form and 20-question Biblical Survey with an applicant
    And I submit the application
    Then a new recruitment application is created with status "Active"
    And an endorsement request is automatically dispatched to the applicant's DGroup Leader
    And a personalized magic tracking link is issued for the applicant

  Scenario: Unauthorized user is prevented from submitting a walk-in application
    Given I am not signed in with an account that has Recruitment Submission permission
    When I attempt to access the walk-in recruitment application form
    Then I am denied access to submit a walk-in application

  Scenario: Inactive member full reactivation pre-fills the walk-in application form
    Given an administrator has initiated a Full Reactivation for a deactivated Welcome Center member
    And I am signed in with Recruitment Submission permission
    When the walk-in recruitment application form opens for that member
    Then I see a "Member Reactivation Application" banner at the top of the form
    And the applicant's personal details, work information, DGroup details, and existing profile photo are pre-filled
    When I review and update the details, complete the Biblical Survey, and submit the form
    Then a new active reactivation application is created linked to the returning member

  Scenario: Applicant tracks recruitment progress using a personalized magic tracking link
    Given I have an active Welcome Center recruitment application
    When I open my personalized magic tracking link
    Then I see my target role and current application status
    And I see a progress bar indicating my completion percentage
    And I see a timeline of the nine recruitment steps showing which steps are completed, pending, or locked
    And I see my DGroup Leader endorsement status

  Scenario: Visitor without a tracking link is prompted to use their personalized link
    Given I do not have a personalized magic tracking link in my browser
    When I visit the recruitment progress tracking portal directly
    Then I am prompted to access the page using the personalized tracking link sent for my application
    And no applicant personal details or pipeline data are displayed

  Scenario: Magic tracking link expires for deployed, archived, or withdrawn applications
    Given my recruitment application has transitioned to "Deployed"
    When I open my previously issued magic tracking link
    Then I see a notice that my tracking link has expired because my application is complete
    And I am directed to open my Member Profile to view my volunteer details and Sunday schedule

  Scenario: Magic tracking link expires when an application is archived or withdrawn
    Given my recruitment application status is "Archived" or "Withdrawn"
    When I open my previously issued magic tracking link
    Then I see a notice that the tracking link is no longer active
    And my application timeline is no longer accessible through the link

  Scenario: DGroup leader endorsement gates Step 4 and Step 9 unless overridden
    Given I have submitted my application and completed Step 1 (Registration)
    And my DGroup Leader endorsement is still pending
    When I view my application timeline via my tracking link
    Then I see that my DGroup Leader endorsement is awaiting approval
    And Step 4 (Observation) and Step 9 (Deployment) remain gated until endorsement is approved or overridden by a Recruitment Manager

  Scenario: Prayer Coach applicant completes Role-Specific Onboarding
    Given my target role is "Prayer Coach"
    And I reach Step 6 in the recruitment timeline
    When I view my application steps
    Then I see a requirement to serve one Sunday service as an Usher
    And the step must be completed before proceeding

  Scenario: Non-Prayer Coach applicant bypasses Role-Specific Onboarding
    Given my target role is "Usher"
    And I reach Step 6 in the recruitment timeline
    When I view my application steps
    Then Step 6 is automatically marked as "Skipped"

  Scenario: IMT Support and VMT Support applicants follow streamlined post-orientation steps
    Given my target role is "IMT Support"
    When I view my recruitment timeline
    Then Steps 4 (Observation), 5 (Evaluation), and 6 (Prayer Coach Onboarding) are marked as "Skipped"
    And completing Orientation advances my application directly to Step 7 (CCF VMT Registration)
    Given another applicant's target role is "VMT Support"
    When they complete Step 4 (Observation)
    Then Steps 5 (Evaluation) and 6 (Prayer Coach Onboarding) are marked as "Skipped"
    And their application advances directly to Step 7 (CCF VMT Registration)

  Scenario: Applicant confirms CCF VMT Registration
    Given I am at Step 7 (CCF VMT Registration) in the timeline
    When I complete registration in the external CCF VMT system
    And I confirm my CCF VMT registration status on my timeline
    Then my VMT registration is recorded as confirmed
    And my application is ready to proceed to Step 8

  Scenario: Applicant reviews RFID status and selects Sunday service commitments
    Given I am at Step 8 (RFID Releasing and Service Commitments)
    When I view my application steps
    Then I see the status of my assigned RFID card
    And I can select my preferred Sunday service commitments (e.g., 1st Sunday, 3rd Sunday)
    When I save my commitments
    Then my service commitments are recorded on my application
