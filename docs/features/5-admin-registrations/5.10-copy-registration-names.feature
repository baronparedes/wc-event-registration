Feature: Copy and View Registration Names for Sharing
  As an admin
  I want to copy registration names and selected details to my clipboard or inspect them in a standalone View Names page
  So that I can quickly review or share attendee rosters in chat, docs, or operational checklists

  Context: Business Rules
    - Both the quick "Copy Names" dialog and the companion standalone "View Names" page are accessible from the event's Member Registrations page
    - Both views operate on the full set of registrations for the event, not only the currently scrolled rows
    - Admins can choose core fields to include (such as Full Name, Member ID, Email, Role, Category) and dynamic event answer fields
    - At least one core field is always included so output is never empty
    - Dynamic fields are searchable so admins can locate fields quickly on long forms
    - Output uses human-readable labels and formatted values
    - The standalone View Names page presents the formatted roster directly on screen for easy reading, selection, and copying
    - If no registrations exist, a clear empty message is shown and empty text is not copied to the clipboard
    - Loaded names data is briefly cached to keep repeated copy or view interactions fast

  Scenario: Open Copy Names dialog and copy selected fields
    Given I am viewing the Member Registrations page for an event with registrations
    When I click "Copy Names"
    And I select core fields (Full Name, Email) and optional dynamic answer fields
    And I click "Copy to Clipboard"
    Then the clipboard contains one formatted entry per registration across the entire event
    And only the selected fields are included

  Scenario: Open the standalone View Names page
    Given I am on an event's Member Registrations page
    When I navigate to "View Names"
    Then the standalone View Names page opens displaying the formatted registration roster for the entire event
    And I can customize included core and dynamic fields, inspect the formatted output on screen, and copy it to my clipboard

  Scenario: Search dynamic fields when selecting columns
    Given the event has many dynamic registration fields
    When I type a keyword into the dynamic field search box
    Then matching dynamic fields remain visible while non-matching fields are filtered out
    And my selected field count remains visible

  Scenario: Full event coverage regardless of infinite scroll position
    Given an event has many registrations and I have only viewed the first batch in the list
    When I use Copy Names or open View Names
    Then all registrations for the event are included, not only the rows loaded in the table

  Scenario: No registrations available
    Given an event has no registrations
    When I open Copy Names or View Names
    Then I see a clear message stating there are no registrations available
    And clipboard content is not overwritten with empty text
