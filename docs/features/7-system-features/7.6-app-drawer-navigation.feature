Feature: App Drawer Navigation
  As a user or administrator
  I want a consistent, permission-aware, and context-aware side navigation drawer
  So that I can move effortlessly between the main hub, my personal items, administrative tools, and active entity workspaces

  Context: Business Rules
    - The App Drawer Navigation is accessible via the menu toggle button in the application header
    - Navigation sections and links adapt dynamically to the user's authentication status, member profile availability, and granular administrative permissions
    - Main Navigation items include:
      - "Hub" (always visible)
      - "My Approvals" with a live pending count badge for signed-in users who do not access the administrative Approvals workspace
      - "My Profile" shown only when the signed-in user has a linked member profile
      - "Sign In" shown only when the user is not signed in
    - Administrative Navigation items appear only for users with administrative permissions and are filtered individually by permission:
      - "Hub Calendar"
      - "Approvals" with a live pending count badge
      - "Recruitment" (shown to users with recruitment review or management permissions)
      - "Manage Events" and "Manage Forms"
      - "Manage Members"
      - "Manage Services" (shown to users with service management permissions)
      - "Settings" (shown to users with at least one settings-area permission)
      - "Chat with Hub AI"
    - Context-specific workspaces appear automatically when viewing an Event, Form, or Member detail area:
      - Event Workspace includes "Manage Event", "Manage Registration Fields", "Manage Registrations", "Manage Public Registrations", and "Manage Attendance", alongside an Attendance subsection ("Check-In", "Attendance Fields", "Attendee Details", "Attendance Dashboard", and "Unregistered Members")
      - Form Workspace includes "Manage Form", "Manage Form Fields", and "Manage Submissions"
      - Member Workspace includes "Edit Member", "Service Attendance", "Event History", and "Form Submissions"
    - Authenticated users see their identity summary, legal links, and a "Sign Out" button at the bottom of the drawer
    - The drawer can be closed via the close button or by clicking outside the drawer

  Scenario: Unauthenticated visitor opens the App Drawer
    Given I am not signed in
    When I open the App Drawer Navigation
    Then I see the "Hub" and "Sign In" links in Main Navigation
    And I do not see "My Profile", "My Approvals", or any Administrative or Workspace sections

  Scenario: Signed-in member with a profile sees My Profile and My Approvals with pending count
    Given I am signed in as a standard member who has a matching member profile
    And I have 2 pending approval items assigned to me
    When I open the App Drawer Navigation
    Then I see "Hub", "My Approvals" with a pending badge showing "2", and "My Profile"
    And I do not see "Sign In" or any Administrative navigation sections
    And I see my account identity and a "Sign Out" button at the bottom of the drawer

  Scenario: Signed-in user without a linked member profile does not see My Profile
    Given I am signed in with an account that has no matching member profile
    When I open the App Drawer Navigation
    Then I see "Hub" and "My Approvals"
    And I do not see "My Profile"

  Scenario: Administrator sees permission-filtered Admin Navigation with Hub Calendar and Approvals badge
    Given I am signed in as an administrator with permissions for events, forms, approvals, recruitment, and Hub Calendar
    And my role does not have permission to manage services or settings
    And there are 5 pending approval requests
    When I open the App Drawer Navigation
    Then I see the Admin section containing "Hub Calendar", "Approvals" with a pending badge showing "5", "Recruitment", "Manage Events", "Manage Forms", and "Chat with Hub AI"
    And I do not see "My Approvals" duplicated under Main Navigation
    And I do not see "Manage Services" or "Settings"

  Scenario: Context-aware Event Workspace displays Manage Attendance and Attendance tools
    Given I am an authorized administrator viewing an event management page
    When I open the App Drawer Navigation
    Then I see the "Event Workspace" section titled with the event's name
    And I see links for "Manage Event", "Manage Registration Fields", "Manage Registrations", "Manage Public Registrations", and "Manage Attendance"
    And I see the "Attendance" section with "Check-In", "Attendance Fields", "Attendee Details", "Attendance Dashboard", and "Unregistered Members"
    And I do not see Form or Member workspace sections

  Scenario: Context-aware Form Workspace displays form management links
    Given I am an authorized administrator viewing a form management page
    When I open the App Drawer Navigation
    Then I see the "Form Workspace" section titled with the form's name
    And I see links for "Manage Form", "Manage Form Fields", and "Manage Submissions"
    And I do not see Event or Member workspace sections

  Scenario: Context-aware Member Workspace displays Form Submissions alongside profile history
    Given I am an authorized administrator with member access viewing a member's record
    When I open the App Drawer Navigation
    Then I see the "Member Workspace" section titled with the member's full name
    And I see links for "Edit Member", "Service Attendance", "Event History", and "Form Submissions"
    And I do not see Event or Form workspace sections

  Scenario: Signing out from the App Drawer closes the drawer and clears the session
    Given I am signed in with the App Drawer open
    When I click "Sign Out"
    Then my session ends immediately
    And the drawer closes automatically
    And I am returned to the appropriate public or sign-in view
