Feature: Legacy Recruitment CSV Import
  As a Recruitment Manager
  I want to import historical recruitment records from a structured CSV spreadsheet
  So that legacy volunteer applicant data can be migrated accurately into the recruitment pipeline with duplicate protection and validation

  Context: Business Rules
    - Access to the dedicated Legacy Recruitment CSV Import page is strictly gated by Recruitment Management permission.
    - A downloadable 42-column CSV template is provided so managers can prepare data matching the canonical recruitment columns.
    - Managers can upload a CSV file via drag-and-drop or the file picker.
    - Uploaded files are parsed and validated in the browser before any records are written, producing a live preview.
    - The validation preview displays four summary cards:
      - Total Rows
      - Ready to Import
      - Duplicate Skip
      - Errors
    - Managers can filter preview rows using four filter tabs (All, Ready, Duplicates, Errors) and search across preview rows to inspect individual records before confirming.
    - Duplicate records already present in the recruitment pipeline are flagged for skipping rather than creating duplicate applications.
    - Rows containing validation errors (such as missing required fields or malformed values) are clearly highlighted with actionable error messages.
    - Executing the import requires explicit confirmation through a confirmation dialog.
    - Upon completion, a post-import summary displays the counts of Newly Inserted, Skipped Duplicates, and Processed records.

  Scenario: Recruitment Manager downloads the 42-column CSV template
    Given I am signed in as a Recruitment Manager
    And I navigate to the Legacy Recruitment CSV Import page from the Recruitment Pipeline Actions menu
    When I click "Download Template"
    Then a 42-column CSV template file matching the canonical recruitment fields is downloaded to my device

  Scenario: Recruitment Manager uploads a CSV file and reviews validation summary cards
    Given I am on the Legacy Recruitment CSV Import page
    When I drag and drop or select a CSV file containing legacy recruitment records
    Then the system parses and validates all rows immediately
    And I see summary cards showing counts for "Total Rows", "Ready to Import", "Duplicate Skip", and "Errors"
    And I see a preview table of the parsed applicant rows with their validation statuses

  Scenario: Recruitment Manager filters and searches preview rows before importing
    Given I have uploaded a CSV file containing ready rows, duplicates, and rows with errors
    When I switch between the "All", "Ready", "Duplicates", and "Errors" filter tabs
    Then the preview table updates to show only rows matching the selected category
    When I type a candidate's name or email in the search bar
    Then the preview table narrows to matching rows within the active filter tab

  Scenario: Recruitment Manager confirms and completes a legacy CSV import
    Given I have uploaded a CSV file with rows marked "Ready to Import" and some "Duplicate Skip" rows
    When I click to start the import
    Then a confirmation dialog appears summarizing the records to be imported and skipped
    When I confirm the import
    Then the valid records are imported into the recruitment pipeline
    And duplicate records are skipped without overwriting existing applications
    And I see a post-import summary displaying the counts for "Newly Inserted", "Skipped Duplicates", and "Processed"

  Scenario: System prevents importing rows with validation errors
    Given I have uploaded a CSV file containing rows with missing required fields or invalid dates
    When the validation preview renders
    Then the invalid rows are counted under the "Errors" summary card and listed under the "Errors" tab with specific issue descriptions
    And invalid rows are not imported into the pipeline until corrected and re-uploaded

  Scenario: Read-only Recruitment Reviewer cannot access Legacy Recruitment CSV Import
    Given I am signed in as a read-only Recruitment Reviewer without Recruitment Management permission
    When I attempt to access the Legacy Recruitment CSV Import page
    Then I am denied access and the import action is not available in my Actions menu
