Feature: Import and Sync Members
  As an admin
  I want to import members via CSV or sync with Google Sheets
  So that I can add or update many member profiles accurately in one controlled operation

  Context: Business Rules
    - The member import workspace provides multi-source tabs: CSV Upload, Google Sheet Sync, and Google Sheet Reverse Sync
    - Import matches columns by header name rather than column order
    - Six fields are required for every imported member row: Member ID (RFID), First Name, Last Name, Nickname, Role, and Category
    - A collapsible CSV format guide explains expected headers and provides a one-click copy template action
    - Admins always review a preview before committing changes, showing which rows will be inserted, updated, have their Member ID updated, or rejected with errors
    - Preview rows are expandable to inspect field-by-field before-and-after diffs
    - Committing changes requires passing through a pre-commit confirmation dialog summarizing the operation
    - Validation is all-or-nothing: if any row has a validation error or identity conflict, committing the batch is blocked until resolved
    - Non-core columns are preserved as member metadata
    - Upsert rule 1: if Member ID matches an existing member, that member is updated
    - Upsert rule 2: if Member ID does not match but First Name + Last Name + Nickname matches exactly one existing member, that member's Member ID and profile are updated
    - If a Member ID match and a name-triplet match point to different existing members, the row is flagged as a conflict

  Scenario: View CSV format guide and copy template
    Given I am on the Import Members page under the CSV Upload tab
    When I expand the collapsible CSV format guide
    Then I see the list of required and optional column headers
    And I can click "Copy Template" to copy a ready-to-use header template to my clipboard

  Scenario: Upload CSV, inspect expandable field diffs, and commit with confirmation
    Given I am on the CSV Upload tab
    When I upload a valid CSV containing all 6 required fields (Member ID, First Name, Last Name, Nickname, Role, Category)
    Then I see a preview summarizing total counts for Insert, Update, Update Member ID, and Error rows
    When I expand an updated row in the preview
    Then I see a row-level field diff comparing current values to incoming values
    When I click to commit the import
    Then a pre-commit confirmation dialog appears summarizing the changes to be applied
    When I confirm in the dialog
    Then all valid changes are applied atomically and a success summary is shown

  Scenario: Missing any of the 6 required fields blocks commit
    Given my CSV has a row missing Role or Category or Nickname
    When I upload the file
    Then the affected row is marked with a clear validation error in the preview
    And the commit action is blocked until all errors are fixed

  Scenario: Single row conflict rejects the entire batch
    Given my CSV contains multiple valid rows and 1 row where Member ID matches one member while First Name + Last Name + Nickname matches a different member
    When I upload the file
    Then the conflicting row is marked as a conflict with row-level details
    And the batch cannot be committed so no member records are partially changed

  Scenario: Member ID updated via matching name triplet
    Given an existing member matches on First Name, Last Name, and Nickname
    And the uploaded row provides a new Member ID for that person
    When I preview and confirm the import
    Then the row is categorized as "Update Member ID"
    And the member's Member ID and profile fields are updated upon commit

  Scenario: Sync members from Google Sheet
    Given I am on the Import Members page
    When I switch to the "Google Sheet Sync" tab
    And I load data from the configured Google Sheet
    Then I see the same preview, expandable row-level field diffs, validation checks, and pre-commit confirmation dialog before applying changes

  Scenario: Reverse sync members to Google Sheet
    Given I am on the Import Members page
    When I switch to the "Google Sheet Reverse Sync" tab
    Then I can review and push current platform member records back to the linked Google Sheet with confirmation
