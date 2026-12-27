Feature: Connected Apps and Identity Broker
  As an administrator or ministry member
  I want to manage trusted partner applications, rotate API keys without downtime, grant member access, and sign in seamlessly with Welcome Hub
  So that approved ministry tools can authenticate Welcome Hub members securely and receive real-time access revocation updates

  Context: Business Rules
    - Access to the Connected Apps management console under Settings is restricted to authorized administrators
    - The management console is organized into three tabs:
      1. "Apps": Register, configure, and manage partner applications, API keys, member access, and embeddable sign-in buttons
      2. "Reconcile & Bulk Grant": Review access alignment and grant or reconcile partner app access across members and roles in bulk
      3. "Activity Log": Inspect sign-in launches, access grants, revocations, key rotations, and webhook delivery activity
    - Zero-downtime API key rotation supports up to two active API keys per partner application at the same time
    - Newly generated API keys are revealed in plaintext exactly once at creation time and cannot be viewed again afterward
    - Administrators can open a bulk access dialog to grant partner app access to individual members or entire roles
    - Each connected app provides a hosted "Sign in with Welcome Hub" embed snippet generator with a live visual preview for partner integrators
    - When a signed-in member launches or signs in to a partner app, first-time launches present a clear consent screen detailing shared profile information, while previously approved apps support silent pass-through
    - When an administrator revokes a member's access to a partner app, the platform dispatches an access-revoked webhook notification to the partner app so it can terminate the member's downstream session

  Scenario: Administrator registers a connected partner application and generates an API key
    Given I am signed in as an authorized administrator under Settings → Connected Apps
    When I am on the "Apps" tab and register a new partner application with its name, allowed redirect addresses, and webhook destination
    And I generate an API key for the application
    Then the new API key is revealed once in plaintext with a reminder to copy and store it securely
    And after I close the reveal dialog, only a masked key identifier remains visible

  Scenario: Administrator performs zero-downtime API key rotation with up to two active keys
    Given a connected partner application currently has one active API key
    When I generate a second API key for that application
    Then both keys remain active simultaneously so the partner application can switch over without downtime
    When I attempt to generate a third active key while two are already active
    Then the system prevents adding a third key until one of the existing keys is revoked
    When I revoke the older key after cutover
    Then only the new key remains active

  Scenario: Administrator grants access in bulk by member or role and reconciles grants
    Given I am on the Connected Apps page
    When I open the bulk member and role access dialog for a partner app or use the "Reconcile & Bulk Grant" tab
    And I select target roles or specific members and confirm the grant
    Then those members are granted access to the partner application
    And the grant activity is recorded in the "Activity Log" tab

  Scenario: Administrator previews and copies the Sign in with Welcome Hub embed snippet
    Given I am viewing a configured partner application on the "Apps" tab
    When I open the "Sign in with Welcome Hub" embed preview
    Then I see a live preview of the hosted sign-in button
    And I can copy the ready-to-use embed snippet for the partner app's login page

  Scenario: Member completes first-time consent and enjoys silent pass-through on subsequent launches
    Given I am a signed-in member who has been granted access to a connected partner application
    When I sign in to the partner app via "Sign in with Welcome Hub" for the first time
    Then I see a consent screen explaining what profile information will be shared with the partner app
    When I approve consent
    Then I am redirected into the partner application signed in as myself
    When I launch the same partner app again later
    Then my prior consent is recognized and I pass through silently without being prompted again

  Scenario: Revoking a member's access sends an access-revoked webhook notification
    Given a member currently has active access to a connected partner application with a configured webhook destination
    When an administrator revokes that member's access to the partner application
    Then the member can no longer launch or sign in to the partner app via Welcome Hub
    And the system dispatches an access-revoked webhook notification to the partner app
    And the revocation and webhook delivery outcome appear in the "Activity Log" tab
