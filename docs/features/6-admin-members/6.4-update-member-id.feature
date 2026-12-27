Feature: Update Member ID
  As an admin
  I want to change a member's ID (RFID or identifier)
  So that I can correct IDs or handle replacement membership cards safely

  Context: Business Rules
    - Member ID cannot be edited inline on the member profile; it is updated through a dedicated Update Member ID dialog
    - The dialog displays an inline warning banner showing the current member's name and current Member ID to prevent accidental updates
    - The new Member ID input automatically receives focus when the dialog opens to support immediate RFID card scanning
    - The submit button is disabled whenever the new Member ID field is empty or unchanged from the current Member ID
    - The new Member ID must be unique across all members
    - Once updated, the old Member ID immediately stops working for lookups and the new Member ID takes effect immediately
    - Existing registrations, attendance logs, and historical records remain linked to the member without disruption
    - ID updates are performed one member at a time and are recorded in the system audit trail

  Scenario: Open Update Member ID dialog with warning banner and RFID auto-focus
    Given I am viewing a member named "Jane Smith" with current Member ID "1324250891"
    When I click "Update Member ID"
    Then the Update Member ID dialog opens
    And an inline warning banner clearly displays "Jane Smith" and current Member ID "1324250891"
    And the New Member ID input is automatically focused for immediate RFID scanner input
    And the submit button is initially disabled

  Scenario: Update member's ID successfully
    Given the Update Member ID dialog is open for a member with current ID "1324250891"
    When I scan or type the new Member ID "1324250892"
    Then the submit button becomes enabled
    When I click the submit button
    Then the member's ID is updated immediately to "1324250892" without an extra confirmation modal
    And I see a success message confirming the Member ID update

  Scenario: Submit button stays disabled when input is empty or unchanged
    Given the Update Member ID dialog is open for a member with current ID "1324250891"
    When the New Member ID field is empty
    Then the submit button is disabled
    When I enter the same ID "1324250891"
    Then the submit button remains disabled

  Scenario: Fail to update with a duplicate Member ID
    Given a member has ID "1324250891"
    And another member already uses ID "1324250892"
    When I enter "1324250892" in the Update Member ID dialog and submit
    Then I see an error indicating the Member ID is already in use
    And the member's ID remains unchanged

  Scenario: Cancel Member ID update
    Given I have opened the Update Member ID dialog and typed a new ID
    When I click "Cancel"
    Then the dialog closes
    And the member's ID remains unchanged

  Scenario: Old ID stops working and new ID works immediately while preserving history
    Given a member with existing event registrations had their ID updated from "1324250891" to "1324250892"
    When a lookup is attempted using the old ID "1324250891"
    Then the member is not found
    When a lookup is attempted using the new ID "1324250892"
    Then the member profile is found immediately
    And all prior registrations and attendance history remain linked to the member
