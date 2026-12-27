Feature: Admin Login
  As an administrator or staff member
  I want to sign in to the platform using my social account or email and password
  So that I can securely access the administrative areas permitted by my assigned role

  Context: Business Rules
    - The sign-in page presents "Sign in with Google" and "Sign in with Yahoo" as the primary sign-in options
    - Email and password sign-in is reserved for administrative accounts and is revealed behind a toggle on the sign-in page
    - Administrative access and permissions are verified by the backend based on the user's assigned administrative role
    - Invalid email or password credentials display a generic error message without revealing whether an account exists
    - Active sessions persist across page refreshes and browser tabs until the user signs out or the session ends
    - Return-destination redirect links are validated to allow only internal application destinations
    - If a signed-in user without administrative privileges has a return destination pointing to an administrative page, they are safely redirected to the homepage instead
    - Repeated authentication attempts are subject to platform security protections against abuse

  Scenario: Sign-in page displays social providers first with email and password behind a toggle
    Given I am not signed in
    When I visit the sign-in page
    Then I see "Sign in with Google" and "Sign in with Yahoo" as the primary options
    And the email and password form is hidden behind an email sign-in toggle
    When I select the option to sign in with email and password
    Then the empty email and password fields and the "Sign In" button appear

  Scenario: Administrator signs in with email and password
    Given I am on the sign-in page and have expanded the email and password option
    And I have valid credentials for an account with an assigned administrative role
    When I enter my email and password and click "Sign In"
    Then my administrative role and permissions are verified by the system
    And I am redirected to the administrative dashboard or my requested internal destination

  Scenario: Administrator sees a generic error with invalid credentials
    Given I am on the sign-in page with the email and password form visible
    When I enter an incorrect password or an unrecognized email address
    And I click "Sign In"
    Then I see a generic error message stating that the email or password is invalid
    And the message does not reveal whether the email address is registered
    And I remain on the sign-in page

  Scenario: Safe redirect handling sends non-admin social sign-ins away from admin routes
    Given I am not signed in
    And I arrive at the sign-in page with a return destination pointing to an administrative page
    When I sign in with Google or Yahoo using an account that has no administrative role
    Then my session is established as a standard signed-in user
    And instead of entering the administrative page, I am redirected safely to the homepage

  Scenario: Unsafe external redirect destination is ignored
    Given I am not signed in
    And I arrive at the sign-in page with a return destination pointing to an external website
    When I sign in successfully
    Then the external destination is ignored
    And I am redirected to the default internal landing page for my role

  Scenario: Session persists across page refreshes and browser tabs
    Given I have signed in as an administrator
    When I refresh the browser or open an administrative page in a new tab
    Then my session remains active without requiring me to sign in again
    And my role-based permissions remain enforced

  Scenario: Already signed-in administrator visiting the sign-in page is redirected
    Given I am already signed in with an administrative role
    When I navigate directly to the sign-in page
    Then I am automatically redirected to the administrative workspace
    And I do not see the sign-in form
