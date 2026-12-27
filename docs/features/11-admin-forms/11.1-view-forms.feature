Feature: View Administrative Forms
  As an administrator
  I want to view a list of all dynamic forms
  So that I can manage them, check their status and submission windows, preview them, and access their submissions

  Context: Business Rules
    - Forms are listed in an infinite-scroll table on desktop and as cards on mobile
    - Each form displays its Title, Slug, Audience, Duplicate Policy, Submission Window, Status, and Created Date
    - Submission Window is displayed in human-readable form: "Always open", "Opens" with start date, "Closes" with end date, or a date range when both start and end dates are set
    - Administrators with write access can Preview, Edit, Duplicate, configure Fields, and view Submissions
    - Administrators with read-only access can Preview forms and view Submissions, but cannot create, edit, duplicate, or configure fields
    - The list can be searched by Title or Slug

  Scenario: View forms list on desktop
    Given I am an administrator with access to view admin data
    And I am on a desktop viewport
    When I navigate to the Admin Forms page
    Then I see a list of forms in a table
    And each form row displays Title, Slug, Audience, Duplicate Policy, Submission Window, Status, and Created Date

  Scenario: View forms list on mobile
    Given I am an administrator with access to view admin data
    And I am on a mobile device
    When I navigate to the Admin Forms page
    Then I see a list of forms as mobile cards
    And each card displays Title, Slug, Status, Created Date, Audience, Duplicate Policy, and Submission Window

  Scenario: View submission window states across forms
    Given forms exist with different submission window configurations
    When I view the Admin Forms list on desktop or mobile
    Then a form with no open or close dates displays "Always open"
    And a form with only an opening date displays when it opens
    And a form with only a closing date displays when it closes
    And a form with both opening and closing dates displays the full date range

  Scenario: Search for forms
    Given I am on the Admin Forms page
    And the page has loaded
    When I type a search term in the search input
    Then the forms list filters to match the search term in Title or Slug
    And I can clear the search to see all forms again

  Scenario: Access form actions as an administrator with write access
    Given I am an administrator with write access
    When I am on the Admin Forms page
    Then I see actions for each form: Preview, Edit, Duplicate, Fields, and Submissions
    And I see a button to create a "New Form"

  Scenario: Access form actions as a read-only administrator
    Given I am an administrator with read-only access
    When I am on the Admin Forms page
    Then I see only the "Preview" and "Submissions" actions for each form
    And I do not see the "New Form", "Edit", "Duplicate", or "Fields" actions
