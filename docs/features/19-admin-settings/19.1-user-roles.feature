Feature: Admin User Roles and Permissions Management
  As a Super Admin
  I want to manage user role assignments and configure built-in and custom roles with granular permissions
  So that I can tailor administrative access across ministry teams while safeguarding critical security controls

  Context: Business Rules
    - Access to the Roles and Permissions settings page is strictly restricted to Super Admin users
    - The interface is organized into two tabs: "User Assignments" and "Roles & Permissions"
    - The platform includes six built-in system roles: Super Admin, Admin, SLOD, VMT, IMT, and Kiosk
    - Super Admins can also create, edit, and delete custom roles with custom labels, descriptions, and granular permission selections
    - Labels, descriptions, and permissions can be edited on both custom roles and non-Super Admin built-in system roles
    - The Super Admin role itself is strictly protected from modification, editing, or revocation to prevent lockout
    - The "Manage Admin Roles" and "View Audit Logs" permissions are strictly exclusive to Super Admin and cannot be granted to any other built-in or custom role
    - A custom role cannot be deleted while it is currently assigned to one or more users
    - Built-in system roles cannot be deleted
    - Each user can hold one primary administrative role assignment, and users with a verified member profile display a shield check indicator

  Scenario: Super Admin views user role assignments on the User Assignments tab
    Given I am signed in as a Super Admin
    When I navigate to Settings → Roles & Permissions
    Then I land on the "User Assignments" tab
    And I see a list of users with assigned administrative roles showing each user's name, email, assigned role badge, and assignment date
    And users who have a verified member profile display a shield check indicator

  Scenario: Super Admin assigns, updates, and revokes a user's administrative role
    Given I am on the "User Assignments" tab
    When I click "Assign Role to User", select an available user, choose a role such as "VMT", and confirm
    Then the user appears in the assignments list with the "VMT" role badge
    When I edit that user's assignment to a different role and save
    Then the user's role badge updates immediately
    When I revoke that user's role and confirm the warning dialog
    Then the user is removed from the assignments list and reverts to standard member access

  Scenario: Super Admin creates a custom role with tailored permissions
    Given I am signed in as a Super Admin
    When I switch to the "Roles & Permissions" tab
    And I click to create a new custom role
    And I enter a role name, label, description, and select permitted capabilities such as Events and Forms management
    And I save the role
    Then the new custom role appears in the roles list
    And it becomes selectable when assigning roles to users on the "User Assignments" tab

  Scenario: Super Admin edits permissions and details on a non-Super Admin built-in role
    Given I am on the "Roles & Permissions" tab
    When I select a non-Super Admin built-in role such as "SLOD" or "VMT"
    And I update its description or toggle an allowed permission and save
    Then the updated role definition is saved
    And users holding that role inherit the updated permission set

  Scenario: Super Admin role and exclusive security permissions are strictly protected
    Given I am on the "Roles & Permissions" tab
    When I inspect the "Super Admin" role
    Then it is marked as protected and cannot be edited or deleted
    When I edit any other built-in or custom role
    Then the "Manage Admin Roles" and "View Audit Logs" permissions are locked exclusively to Super Admin and cannot be enabled for other roles
    And on the "User Assignments" tab, Super Admin user assignments show a protected indicator without edit or revoke actions

  Scenario: Deleting a custom role is blocked while users are assigned to it
    Given a custom role is currently assigned to at least one user
    When I attempt to delete that custom role from the "Roles & Permissions" tab
    Then the deletion is prevented with a clear message explaining that users must be reassigned or revoked first
    When no users remain assigned to that custom role and I delete it
    Then the custom role is removed from the list
