Feature: View Form Submissions
  As an administrator
  I want to view, search, filter, and export submissions for a specific form
  So that I can monitor responses in real time and analyze collected data

  Context: Business Rules
    - Both write and read-only administrators can view and export form submissions
    - The submissions list automatically refreshes in real time whenever new submissions arrive or existing submissions are updated
    - Administrators can search submissions by respondent name, member ID, email address, or phone number
    - Administrators can filter submissions by Status ("All Statuses", "Pending Approval", "Approved", "Rejected", "Submitted")
    - Administrators can filter submissions by Source ("All", "Members", "Guests")
    - A "Clear" button resets active search and filter selections back to defaults
    - Contextual status banners inform administrators when the form is currently in Draft, Published, or Archived status
    - CSV export downloads only the submissions matching the currently active search and filter criteria

  Scenario: Access form submissions with contextual status banner
    Given I am an administrator with read or write access
    When I click "Submissions" for a specific form on the Admin Forms page
    Then I am directed to the Submissions page for that form
    And I see a contextual banner reflecting whether the form is Draft, Published, or Archived
    And I see a list of submissions with key respondent details and submission status

  Scenario: Real-time auto-refresh of incoming and updated submissions
    Given I am viewing the Submissions page for a published form
    When a respondent submits a new response or an approval decision updates an existing submission
    Then the submissions list refreshes automatically without requiring a manual page reload

  Scenario: Search and filter submissions
    Given I am on the Submissions page for a form
    When I search by a respondent's name, member ID, email, or phone number
    And I select a Status filter such as "Pending Approval", "Approved", "Rejected", or "Submitted"
    And I select a Source filter such as "Members" or "Guests"
    Then the list updates to show only submissions matching all active criteria
    When I click the "Clear" button
    Then the search input and all filters reset to show all submissions

  Scenario: View individual submission details
    Given I am on the Submissions page for a form
    When I select a specific submission
    Then a detail dialog or panel appears
    And I see the respondent's identity information, approval status, and all submitted answers

  Scenario: Export filtered submissions to CSV
    Given I am on the Submissions page for a form
    And I have applied a search query or Status and Source filters
    When I click the "Export" button
    Then a CSV file containing only the currently filtered submissions is generated and downloaded
