Feature: Authentication and Permission Protection
  As the platform
  I want to protect administrative pages with authentication and granular role permissions
  So that only authorized personnel can access each operational area while masking restricted routes from unauthorized users

  Context: Business Rules
    - Public routes such as the homepage, event registration, and open forms are accessible without signing in
    - Unauthenticated users who visit a protected administrative page are redirected to the sign-in page with their intended destination preserved
    - Authenticated users who do not hold an administrative role are redirected to the Not Found page when visiting any administrative page, masking the existence of administrative routes without showing an "Access denied" banner
    - Authenticated administrators who lack the specific permission required for a given administrative page are also redirected to the Not Found page
    - Every administrative area enforces its own granular permission requirement (for example, event management, member records, recruitment, approvals, role management, or audit logs)
    - Supported event-day attendance check-in pages include an offline exception so staff already operating a check-in session are not locked out when internet connectivity drops temporarily
    - Sessions persist across page refreshes and browser tabs, and signing out clears the session immediately
    - Role and permission changes take effect when the user's authorization context refreshes

  Scenario: Unauthenticated user is redirected to sign in with return destination
    Given I am not signed in
    When I try to visit an administrative page such as the events management list
    Then I am redirected to the sign-in page
    And my intended administrative destination is preserved
    When I sign in with an authorized administrative account
    Then I am returned directly to the events management list

  Scenario: Authenticated non-admin user is redirected to Not Found to mask admin routes
    Given I am signed in as a standard member with no administrative role
    When I try to navigate directly to an administrative page
    Then I am redirected to the Not Found page
    And I do not see an "Access denied" banner or confirmation that the administrative page exists

  Scenario: Administrator lacking a specific permission is redirected to Not Found
    Given I am signed in with an administrative role that has permission to manage recruitment
    And my role does not have permission to manage administrative roles or view audit logs
    When I try to navigate directly to the User Roles or Audit Logs settings page
    Then I am redirected to the Not Found page
    And I cannot view or interact with that restricted area

  Scenario: Administrator with matching granular permission accesses the page
    Given I am signed in with an administrative role that includes the required permission for the events area
    When I navigate to the events management page
    Then the page loads normally
    And I can view and use the features permitted by my role

  Scenario: Offline exception preserves access to supported attendance check-in routes
    Given I am an authorized check-in operator actively using a supported event attendance check-in page
    When my device temporarily loses internet connectivity
    Then I am not redirected away to the sign-in or Not Found page
    And I can continue working with the supported offline check-in experience until connectivity returns

  Scenario: Revoked permissions take effect on reload
    Given I am signed in as an administrator viewing an administrative page
    When a Super Admin revokes my administrative role or removes the permission for that area
    And I reload or navigate to that page
    Then my updated permissions are verified
    And I am redirected to the Not Found page

  Scenario: Signing out clears the session and protects administrative routes
    Given I am signed in as an administrator
    When I click "Sign Out"
    Then my session is cleared
    And if I subsequently try to visit an administrative page, I am redirected to the sign-in page

  Scenario: Public pages remain accessible without signing in
    Given I am not signed in
    When I visit the homepage, an open event registration page, or a public form
    Then the page loads normally without prompting me to sign in
