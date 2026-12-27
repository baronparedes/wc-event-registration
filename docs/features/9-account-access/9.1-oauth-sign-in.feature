Feature: Social Account Sign-In (Google and Yahoo)
  As a member, applicant, or staff member
  I want to sign in with my Google or Yahoo account without needing a separate invite
  So that I can maintain an active session to access my member profile, approvals, recruitment status, or permitted administrative areas

  Context: Business Rules
    - Any member, applicant, or staff member can sign in using "Sign in with Google" or "Sign in with Yahoo"
    - No pre-issued invite is required to sign in with Google or Yahoo
    - Successful sign-in establishes an active session that persists across page refreshes and browser tabs
    - Return-destination redirects are validated to permit only internal application destinations
    - If a non-admin user signs in with a return destination pointing to an administrative page, they are safely redirected to the homepage instead
    - If a user cancels the Google or Yahoo consent screen or an authentication error occurs, they are returned to the sign-in page with a clear, friendly message
    - Signing out ends the active session immediately across the application

  Scenario: Member signs in with Google and maintains an active session
    Given I am on the sign-in page
    When I click "Sign in with Google" and complete authentication with my Google account
    Then my active session is established
    And I am redirected to my destination or the homepage
    When I refresh the page or open the application in a new browser tab
    Then I remain signed in without needing to authenticate again

  Scenario: Member signs in with Yahoo
    Given I am on the sign-in page
    When I click "Sign in with Yahoo" and complete authentication with my Yahoo account
    Then my active session is established
    And I see my signed-in identity in the application navigation

  Scenario: Signed-in member is redirected safely to an internal return destination
    Given I am not signed in
    And I visit a member-accessible destination such as my recruitment progress page or member profile
    When I am directed to the sign-in page and complete Google or Yahoo sign-in
    Then I am returned directly to my intended internal destination

  Scenario: Non-admin social sign-in is safely redirected away from administrative routes
    Given I am not signed in
    And I arrive at the sign-in page with a return destination pointing to an administrative page
    When I sign in with Google or Yahoo using an account that does not have an administrative role
    Then I am not sent to the administrative page
    And I am safely redirected to the homepage instead

  Scenario: Cancelled or failed social sign-in returns cleanly to the sign-in page
    Given I am on the sign-in page
    When I click "Sign in with Google" or "Sign in with Yahoo" and cancel the provider prompt
    Then I am returned to the sign-in page
    And no session is created
    And I can choose a sign-in option again

  Scenario: User signs out cleanly
    Given I am signed in via Google or Yahoo
    When I open the navigation drawer and click "Sign Out"
    Then my active session is cleared immediately
    And personal account sections are no longer accessible until I sign in again
