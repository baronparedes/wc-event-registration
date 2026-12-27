Feature: Preview Form with Validation Checks
  As an administrator
  I want to preview a form and test its fields, visibility rules, and validation interactively
  So that I can verify the respondent experience before or after publishing without creating real submissions

  Context: Business Rules
    - Both read-only and write administrators can access Form Preview
    - Preview displays a contextual status notice reflecting the form's current state: Draft, Archived, Published Upcoming (before submission opens), Published Closed (after submission closes), or Published & Open
    - For forms configured with "Members and Public" audience, Preview provides an audience mode switcher ("Member" / "Guest") that filters fields based on their audience applicability
    - Administrators can interactively fill in fields, trigger conditional visibility rules, and run validation checks
    - Running validation in Preview checks required fields and format constraints without saving any submission data or sending notifications

  Scenario: Access Form Preview as a read-only or write administrator
    Given I am an administrator with either read-only or write access
    When I open "Preview" for a form from the Admin Forms list or Form Fields page
    Then I see the rendered form as respondents will experience it
    And I see a clear notice indicating that I am in preview mode and no data will be saved

  Scenario: View status notices for different form lifecycle and window states
    Given forms exist in Draft, Archived, Published Upcoming, Published Closed, and Published & Open states
    When I open Form Preview for each form
    Then the preview header displays the matching status notice ("Draft", "Archived", "Published Upcoming", "Published Closed", or "Published & Open")

  Scenario: Switch between Member and Guest audience modes on a Members and Public form
    Given I am previewing a form whose audience is "Members and Public"
    And the form has fields restricted to members only and fields restricted to public guests only
    When I select "Member" in the audience mode switcher
    Then I see fields applicable to all respondents and members only, while guest-only fields are hidden
    When I switch to "Guest"
    Then I see fields applicable to all respondents and public guests only, while member-only fields are hidden

  Scenario: Test conditional visibility rules and validation interactively
    Given I am previewing a form with required fields and conditional visibility rules
    When I select a trigger value on a controlling field
    Then the dependent field dynamically appears or hides according to its visibility rule
    When I leave a required field blank and test submission validation
    Then I see the exact validation error messages that a respondent would see
    When I fill in all required fields validly and test submission
    Then Preview confirms that all validation checks passed without saving any record to the system
