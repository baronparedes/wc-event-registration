Feature: Bulk Upload Registrations via CSV
  As an admin
  I want to download a CSV template, preview and validate rows, and bulk upload member or public registrations
  So that I can import offline sign-ups or batch updates accurately without entering each registration manually

  Context: Business Rules
    - Bulk CSV upload is supported for both Member Registrations and Public Registrations from their respective admin list pages
    - Admins can download an event-specific CSV template pre-populated with the required core columns and the event's configured registration field headers
    - Uploading a CSV file displays a preview and validation summary before any records are written
    - Validation checks required columns, member ID or email matching, required dynamic fields, option values, and data formats
    - Rows with validation errors are clearly highlighted with row numbers and error reasons
    - Confirmed bulk upload performs a bulk upsert, creating new registrations or updating existing matching registrations according to the upload rules
    - Bulk upload is disabled when the event is Archived

  Scenario: Download CSV template for an event
    Given I am on an event's Member Registrations or Public Registrations page
    When I open "Upload CSV" and click "Download Template"
    Then a CSV template file downloads with the required core columns and all dynamic registration field headers for that event

  Scenario: Preview and bulk upsert valid Member Registrations CSV
    Given I have prepared a valid CSV file with member IDs and registration answers
    When I upload the CSV file in the Member Registrations Upload CSV dialog
    Then I see a preview table and validation summary showing all rows are valid
    When I confirm the import
    Then the registrations are bulk upserted for the event
    And I see a summary of created and updated registrations
    And the Member Registrations list refreshes to show the imported records

  Scenario: Preview and bulk upsert valid Public Registrations CSV
    Given I have prepared a valid CSV file with guest names, emails, contact details, and registration answers
    When I upload the CSV file in the Public Registrations Upload CSV dialog
    Then I see a preview table confirming all rows passed validation
    When I confirm the import
    Then the public registrations are bulk upserted for the event
    And the Public Registrations list refreshes with the imported guests

  Scenario: Catch validation errors during CSV preview before saving
    Given I upload a CSV file containing invalid rows (such as an unknown member ID, invalid email, missing required field, or invalid option value)
    When the preview and validation step runs
    Then invalid rows are flagged with clear per-row error messages
    And the import does not commit invalid records until the file is corrected

  Scenario: Bulk upload unavailable for archived events
    Given an event is in Archived status
    When I view its Member Registrations or Public Registrations page
    Then the Upload CSV action is disabled or unavailable
