Feature: View Member Profile
  As an authenticated member or admin
  I want to view my member profile, history, commitments, and connected apps
  So that I can review my personal details, track my service and event activity, and manage leave requests

  Context: Business Rules
    - Access is restricted to authenticated users (the signed-in member viewing their own profile or an authorized admin)
    - Unauthenticated users attempting to view the profile are redirected to the login page with a return URL
    - If the requested profile does not exist or fails to load, the user is redirected to the homepage
    - The profile header displays a welcoming banner, the member's avatar (with initials fallback), display name, role, category, member ID, and last activity badge if available
    - Information is organized into five main tabs: Info, Events, Forms, Commitments, and Apps
    - The Commitments tab uses the URL tab parameter "commitments" (while continuing to support legacy URL alias links for backwards compatibility)
    - The Info tab displays Personal Details (with verified email indicator when linked to an account), Discipleship Group (DGroup), Sunday Availability, and device Push Notification controls
    - The Forms tab lists the member's submitted forms and opens a Form Submissions detail modal when a submission is selected
    - The Commitments tab displays historical service attendance aligned against historical Sunday commitment snapshots, defaults to the current week's Sunday on mobile viewports, and provides "Request Long Leave" and "Filed Excuses" modals
    - The Apps tab displays external or platform apps connected to the member

  Scenario: Unauthenticated user attempts to view a profile
    Given I am an unauthenticated user
    When I attempt to access the member profile page
    Then I am redirected to the login page
    And the redirect URL preserves the profile page as the return destination

  Scenario: Authenticated user attempts to view a non-existent profile
    Given I am an authenticated user
    When I attempt to access a profile that does not exist
    Then I am redirected to the homepage

  Scenario: View member profile header and navigate all five tabs
    Given I am viewing a valid member profile
    Then I see the profile banner, avatar, display name, role, category, member ID, and last activity badge
    And I see five tabs: Info, Events, Forms, Commitments, and Apps
    When I click the "Events" tab
    Then the Events tab becomes active and displays my event registration history
    When I click the "Commitments" tab
    Then the Commitments tab becomes active and the URL tab parameter updates to "commitments"
    When I visit the profile using a legacy Commitments tab URL alias
    Then the Commitments tab still opens seamlessly
    When I click the "Apps" tab
    Then I see apps connected to my member profile

  Scenario: View Info tab and manage Push Notifications
    Given I am viewing the "Info" tab of my profile
    Then I see Personal Details (email with verified badge if applicable, phone, date of birth, civil status), Discipleship Group (DGroup), and Sunday Availability
    When my device supports push notifications and I toggle the Push Notifications subscription control
    Then my device's notification subscription status updates and a confirmation toast is displayed

  Scenario: Inspect a submitted form in the Form Submissions detail modal
    Given I am viewing the "Forms" tab of my profile
    When I select a previously submitted form from the list
    Then the Form Submissions detail modal opens displaying my submitted responses and submission details

  Scenario: View historical commitment alignment and manage leaves on the Commitments tab
    Given I am viewing the "Commitments" tab of my profile
    Then my past Sunday attendance is evaluated against the historical commitment snapshot in effect on each Sunday
    And on mobile viewports, the view defaults to the current week's Sunday
    When I click "Request Long Leave"
    Then the Request Long Leave modal opens so I can file a long leave directly from my profile
    When I click "Filed Excuses"
    Then the Filed Excuses modal opens listing my submitted excuse requests and their statuses
