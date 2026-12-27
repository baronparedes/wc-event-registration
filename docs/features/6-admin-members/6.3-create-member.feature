Feature: Create Member
  As an admin
  I want to manually create a new member profile in the system
  So that I can add volunteers and members before they register themselves

  Context: Business Rules
    - Required fields: Member ID (unique), First Name, Last Name, Nickname, Role, and Category
    - Full Name is auto-derived from First Name and Last Name and displayed as read-only
    - Optional fields include Email, Phone, Date of Birth, Civil Status, Wedding Anniversary, Discipleship Group details, and Sunday Availability
    - Member ID must be unique across all members and is immutable through standard profile edits after creation
    - Email and phone are validated for format when provided
    - The Create Member submit button remains disabled until the admin makes changes to the form
    - Creating a member does not trigger any event registration
    - A newly created member appears immediately in the Members Directory and search results

  Scenario: Submit button is disabled before changes are made
    Given I open the Create Member form
    When I have not yet entered any values
    Then the submit button is disabled so an empty form cannot be submitted

  Scenario: Create new member with all required fields
    Given I am on the Create Member form
    When I enter:
      - Member ID: "1324250892"
      - First Name: "Jane"
      - Last Name: "Smith"
      - Nickname: "Janie"
      - Role: "Prayer Coach"
      - Category: "Volunteer"
    Then Full Name is automatically derived as "Jane Smith" and shown as read-only
    And the submit button becomes enabled
    When I click "Create Member"
    Then the member is created successfully
    And I see a success confirmation message
    And the new member appears immediately in the Members Directory

  Scenario: Create new member with optional information
    Given I am on the Create Member form
    When I fill in all required fields (Member ID, First Name, Last Name, Nickname, Role, Category)
    And I also provide Email, Phone, Date of Birth, Civil Status, and Sunday Availability
    And I click "Create Member"
    Then the member is created with both required and optional information saved

  Scenario: Fail to create when any required field is missing
    Given I am on the Create Member form
    When I enter some fields but leave Member ID, First Name, Last Name, Nickname, Role, or Category blank
    And I click "Create Member"
    Then I see validation errors for each missing required field
    And member creation is blocked

  Scenario: Fail to create with duplicate Member ID
    Given a member with Member ID "1324250891" already exists
    When I enter Member ID "1324250891" along with valid required fields
    And I click "Create Member"
    Then I see an error indicating the Member ID already exists
    And member creation fails until a unique Member ID is provided

  Scenario: Validate email and phone formats during creation
    Given I am on the Create Member form with all required fields filled
    When I enter an invalid email address or invalid phone number format
    And I click "Create Member"
    Then I see a format validation error
    And member creation is blocked until corrected

  Scenario: Cancel member creation
    Given I am on the Create Member form and have entered partial information
    When I click "Cancel"
    Then the form closes without creating a member
    And I return to the Members Directory
