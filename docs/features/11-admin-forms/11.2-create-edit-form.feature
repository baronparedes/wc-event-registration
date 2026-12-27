Feature: Create and Edit Administrative Forms
  As an administrator with write access
  I want to create new dynamic forms, edit their settings, and manage their lifecycle
  So that I can control how and when data is collected from members and guests

  Context: Business Rules
    - Creating a new form and editing an existing form share the same editor page
    - Required fields: Title, Slug (lowercase letters, numbers, and hyphens), Audience ("Members and Public", "Members Only", or "Public Only"), and Duplicate Policy
    - Description supports Markdown formatting for rich instructions shown to respondents
    - Optional Submission Window settings ("Submission Opens" and "Submission Closes") control when a published form accepts responses; when both are provided, the closing date and time must be after the opening date and time
    - Member Lookup Method ("Both", "RFID", or "Name") is configurable whenever Audience is not "Public Only"
    - Administrators can enable "Send email after completion" to send a confirmation email upon submission
    - Administrators can enable "Require Approval" and optionally specify a Designated Reviewer Email to route submissions for review
    - Administrators can use "Draft with Hub AI" to generate a form blueprint (settings and fields) from a plain-language description
    - Creating a new form saves it as a draft and navigates directly to Manage Fields so questions can be configured immediately
    - Publishing a form requires passing the publish requirements checklist
    - Published forms can be archived or moved back to draft; existing forms can also be duplicated into a new draft

  Scenario: Create a new form and navigate to Manage Fields
    Given I am an administrator with write access
    When I click "New Form" on the Admin Forms page
    Then I am directed to the Form Editor page
    When I enter a Title, Slug, Markdown description, Audience, and Duplicate Policy
    And I optionally configure Submission Opens, Submission Closes, Member Lookup Method, email confirmation, and approval settings
    And I save the form
    Then the form is created in Draft status
    And I am navigated to the Manage Fields page for the newly created form

  Scenario: Validate submission window closing date is after opening date
    Given I am creating or editing a form
    When I set "Submission Closes" to a date and time earlier than or equal to "Submission Opens"
    And I attempt to save the form
    Then I see a validation error stating that the closing date must be after the opening date
    And the form is not saved

  Scenario: Configure Member Lookup Method based on audience
    Given I am creating or editing a form
    When I select "Members Only" or "Members and Public" as the Audience
    Then I can choose the Member Lookup Method: "Both", "RFID", or "Name"
    When I change the Audience to "Public Only"
    Then the Member Lookup Method setting is hidden because member lookup is not used

  Scenario: Configure completion email and approval routing
    Given I am creating or editing a form
    When I enable "Send email after completion"
    And I enable "Require Approval"
    And I enter an optional Designated Reviewer Email
    And I save the form
    Then the form records that submissions require approval and should send a completion email

  Scenario: Generate a form blueprint using Draft with Hub AI
    Given I am creating a new form on the Form Editor page
    When I choose "Draft with Hub AI" and describe the purpose and questions for the form
    Then Hub AI generates a proposed form blueprint including Title, description, settings, and suggested fields
    And I can review and adjust the generated blueprint before creating the form

  Scenario: Edit an existing form
    Given I am an administrator with write access
    When I click "Edit" on a specific form in the Admin Forms page
    Then I am directed to the Form Editor page for that form
    And I can update its Title, Slug, Markdown description, Audience, Duplicate Policy, Submission Window, Member Lookup Method, email, and approval settings

  Scenario: Publish a draft form after passing the requirements checklist
    Given I am editing a form in Draft status
    When I open the Publish action
    Then I see a publish requirements checklist verifying that the form is ready
    When all requirements are met and I confirm publishing
    Then the form status changes to Published and it becomes available according to its submission window

  Scenario: Archive a published form or move it back to draft
    Given I am editing a form in Published status
    When I choose "Archive"
    Then the form status changes to Archived and no longer accepts new submissions
    When I instead choose "Move to Draft" on a published or archived form
    Then the form status returns to Draft so it can be freely edited again

  Scenario: Duplicate an existing form
    Given I am an administrator with write access
    When I click "Duplicate" on a specific form in the Admin Forms page
    Then a duplication dialog appears
    And I must provide a new Title and Slug
    And upon confirmation, a new draft form is created with the same fields and settings
    And I am redirected to edit the new form
