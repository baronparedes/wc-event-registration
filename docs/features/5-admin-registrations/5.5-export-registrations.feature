Feature: Export Registrations to CSV
  As an admin
  I want to export all event registrations as a CSV file
  So that I can analyze data, share with stakeholders, or import into other systems

  Context: Business Rules
    - Export includes all registrations for the event (Submitted, Updated, and Cancelled) with status clearly marked
    - Export scope is always the full event registration set, independent of active search filters or infinite scroll position
    - CSV includes: Member ID, Full Name, Email, Phone, Role, Category, Registration Status, Submitted Date, and all configured field responses
    - Field responses are formatted as human-readable values (labels, not raw codes or JSON)
    - Downloaded CSV filename follows the convention: `{event}-registrations-{timestamp}.csv`
    - Export is rate-limited to prevent abuse
    - Events with no registrations still export a valid CSV containing the header row

  Scenario: Export registrations as CSV with standardized filename
    Given I am viewing the registrations list for an event
    When I click "Export as CSV"
    Then a CSV file is generated and downloaded automatically
    And the filename follows the format `{event}-registrations-{timestamp}.csv`

  Scenario: CSV includes core member columns and formatted field responses
    Given registrations exist with member details and various dynamic field responses
    When I export registrations to CSV and open the file
    Then I see columns for Member ID, Full Name, Email, Phone, Role, Category, Registration Status, Submitted Date, and each event field
    And select, multi-select, date, checkbox, and text answers are formatted cleanly for spreadsheet tools
    And blank optional fields appear empty

  Scenario: Cancelled and updated registrations are accurately represented
    Given an event has both Cancelled and Updated registrations
    When I export registrations to CSV
    Then cancelled registrations appear with Status "Cancelled" and all submitted details preserved
    And updated registrations show Status "Updated" with their latest responses

  Scenario: Export includes full event set regardless of search filter
    Given I have filtered the registrations list using the search box
    When I click "Export as CSV"
    Then the downloaded CSV contains all registrations for the event, not only the filtered rows

  Scenario: Export when no registrations exist
    Given an event has zero registrations
    When I click "Export as CSV"
    Then a CSV file is downloaded containing only the column headers

  Scenario: Export rate limit protection
    Given I have just triggered an export
    When I repeatedly trigger exports beyond the allowed rate limit
    Then I see a rate-limit message asking me to wait before exporting again
