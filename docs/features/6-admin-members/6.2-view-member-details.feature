Feature: View and Edit Member Details
  As an admin
  I want to view and edit a member's complete profile and workspace
  So that I can maintain accurate member information, commitments, notes, and status

  Context: Business Rules
    - The Member Details workspace includes sub-navigation for: Member Profile, Service Attendance, Event History, and Form Submissions
    - Required profile fields: First Name, Last Name, Nickname, Role, and Category
    - Full Name is auto-generated from First Name and Last Name and displayed as read-only
    - Member ID is read-only in the profile editor and must be changed via the dedicated Update Member ID action
    - Optional profile fields include Email, Phone, Date of Birth, Civil Status, Wedding Anniversary, Discipleship Group (DGroup) details, Sunday Availability, and Additional Metadata
    - Email and phone number are validated for format when provided
    - Admins can upload or edit the member's profile avatar directly from the profile
    - The profile header displays a Last Activity badge indicating when the member was last active
    - Sunday Availability displays a commitment history indicator reflecting snapshotted Sunday schedule changes
    - Admins can manage Member Notes, view Connected Apps, and trigger a File Long Leave action for the member
    - Admins can soft-delete an active member or restore a soft-deleted member
    - Inactive Member Reactivation policy applies when restoring or re-engaging long-inactive members according to ministry guidelines
    - Changes are saved immediately when submitted; existing registrations and attendance records remain linked to the member

  Scenario: View member profile and sub-navigation
    Given I am viewing a member's detail page
    When the page loads
    Then I see sub-navigation tabs for Member Profile, Service Attendance, Event History, and Form Submissions
    And I see the member's editable avatar, Full Name, Member ID (read-only), and Last Activity badge
    And I see profile sections for Personal Information (including Civil Status and Anniversary), Discipleship Group (DGroup), Sunday Availability (with commitment history indicator), Member Notes, Connected Apps, and Additional Metadata
    And I see actions to Update Member ID, File Long Leave, and Delete or Restore the member

  Scenario: Edit required and optional member information
    Given I am viewing an active member's profile
    When I update the member's First Name, Last Name, Nickname, Role, or Category
    Then Full Name updates automatically as a read-only derived value
    When I update optional fields such as Email, Phone, Date of Birth, Civil Status, and Anniversary
    And I click "Save Changes"
    Then the changes are saved immediately
    And I see a confirmation message that the member was updated

  Scenario: Validation blocks saving when required fields are missing or invalid
    Given I am editing a member's profile
    When I clear a required field such as First Name, Last Name, Nickname, Role, or Category, or enter an invalid email or phone format
    And I click "Save Changes"
    Then I see clear validation errors for the affected fields
    And the changes are not saved until corrected

  Scenario: Update member avatar
    Given I am viewing a member's profile
    When I select a new profile image using the avatar upload control
    Then the member's avatar is updated and displayed immediately in the profile header

  Scenario: Update Sunday Availability and DGroup details
    Given I am editing a member's profile
    When I update their Discipleship Group details and Sunday Availability commitments
    And I click "Save Changes"
    Then the updated DGroup and Sunday commitments are saved
    And the commitment history indicator reflects that Sunday commitment changes are tracked over time

  Scenario: File Long Leave for a member from their profile
    Given I am viewing an active member's profile
    When I click the "File Long Leave" action
    Then I can submit a long leave request on behalf of that member with valid Sunday start and end dates and a reason

  Scenario: View Connected Apps and Additional Metadata
    Given I am viewing a member's profile
    When I inspect the Connected Apps and Additional Metadata sections
    Then I see which external or platform apps are linked to the member
    And I see any additional metadata key-value attributes stored for the member

  Scenario: Soft delete and restore a member under reactivation policy
    Given I am viewing an active member's profile
    When I click "Delete Member" and confirm the soft delete
    Then the member is marked as deleted while preserving historical records
    When I later view the deleted member and click "Restore Member"
    Then the member is restored to active status in accordance with the Inactive Member Reactivation policy
    And if the member was inactive under the reactivation policy, any reactivation guidance or status indicator is surfaced to the admin

  Scenario: Member ID cannot be edited inline
    Given I am editing a member's profile
    When I inspect the Member ID field
    Then the field is read-only
    And I must use the dedicated Update Member ID workflow to change it
