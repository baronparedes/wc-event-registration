Feature: Volunteer Recruitment Settings
  As an administrator or VMT manager
  I want to configure the global rules, applicant copy, doctrinal survey bank, and DGroup leader endorsement prompts for the recruitment pipeline
  So that volunteer intake, reactivation thresholds, role descriptions, and theological screening stay aligned with ministry standards

  Context: Business Rules
    - Access to Volunteer Recruitment Settings is granted to users holding Recruitment Management permission (including VMT managers alongside authorized administrators)
    - The settings interface is organized into four tabs:
      1. "General & Status": Controls global intake open/closed status, pre-qualification gates (age range, minimum DGroup months, GLC completion), external VMT registration link, Step 3 Orientation instructions, and Member Reactivation Rules thresholds
      2. "Roles & Applicant Copy": Configures recruitable ministry role overviews, responsibilities, role categories, applicant privacy waiver text, and applicant attestation statements
      3. "Doctrinal Survey Questions": Manages the True/False statements, expected answers, Biblical guides, and active status for the 20-Question Doctrinal Survey Bank
      4. "DGroup Endorsement Prompts": Configures the dynamic questions, help text, active status, and required flags shown in the DGroup Leader endorsement review flow
    - Opening or closing recruitment intake updates the intake visibility across the Welcome Hub homepage and walk-in kiosk
    - Member Reactivation Rules define the thresholds governing when returning or previously inactive members follow reactivation rules during intake
    - The "Save Settings" button remains disabled until unsaved changes are made

  Scenario: VMT manager updates Intake Status, pre-qualification gates, and Member Reactivation Rules
    Given I am signed in as a user with Recruitment Management permission such as a VMT manager
    And I navigate to Settings → Recruitment Settings
    When I am on the "General & Status" tab
    And I toggle the "Intake Status" switch to "Closed"
    And I update the "Step 3 Orientation Instructions" and adjust the "Minimum Age" pre-qualification gate
    And I update the Member Reactivation Rules thresholds
    Then the "Save Settings" button becomes enabled
    When I click "Save Settings"
    Then all updated general settings and reactivation thresholds are saved
    And a success toast confirms the update

  Scenario: Administrator updates Roles & Applicant Copy
    Given I am on the Volunteer Recruitment Settings page
    When I switch to the "Roles & Applicant Copy" tab
    And I update a ministry role's overview, responsibilities, and category
    And I revise the privacy waiver text and applicant attestation statements
    And I click "Save Settings"
    Then the updated role descriptions, privacy waiver, and attestations are saved
    And new applicants see the updated copy during Step 1 registration

  Scenario: Administrator configures Doctrinal Survey Questions
    Given I am on the Volunteer Recruitment Settings page
    When I switch to the "Doctrinal Survey Questions" tab
    Then I see the list of True/False statements for the 20-Question Doctrinal Survey Bank
    When I update a question's statement text, change its expected answer, revise its Biblical Guide reference, and toggle its active status
    And I click "Save Settings"
    Then the doctrinal survey question updates are saved for future applicants and Step 2 interviewers

  Scenario: Administrator configures DGroup Endorsement Prompts
    Given I am on the Volunteer Recruitment Settings page
    When I switch to the "DGroup Endorsement Prompts" tab
    Then I see the dynamic fields used in the DGroup Leader endorsement form
    When I edit a prompt's label and help text
    And I mark the prompt as both Active and Required
    And I click "Save Settings"
    Then the updated endorsement prompt configuration is saved

  Scenario: Unauthorized administrator without Recruitment Management permission cannot access Recruitment Settings
    Given I am signed in as an administrator whose role does not include Recruitment Management permission
    When I attempt to visit Recruitment Settings directly
    Then I am redirected to the Not Found page
