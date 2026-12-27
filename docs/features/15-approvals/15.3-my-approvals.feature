Feature: My Approvals In-App Inbox
  As a signed-in user with assigned approval responsibilities
  I want a dedicated in-app inbox showing requests assigned to me or my roles
  So that I can review and decide on pending approvals directly inside the application without searching for email links

  Context: Business Rules
    - My Approvals is accessible to any signed-in user, including non-admin members and volunteers who hold approver roles
    - Unauthenticated visitors attempting to open My Approvals are redirected to the login page
    - The inbox lists only requests assigned directly to the signed-in user or to one of their assigned admin or volunteer roles
    - Status filters allow viewing "Pending", "Approved", "Declined", and "All" requests
    - The layout adapts responsively to a table on desktop and cards on mobile, showing requester avatars, titles, entity types, statuses, and timestamps
    - Users can inspect request details and submit Approve or Decline decisions directly in-app
    - Declining a request requires entering decision notes
    - Delegation and reassignment controls are not available in My Approvals

  Scenario: Unauthenticated visitor is redirected to login
    Given I am not signed in
    When I attempt to navigate to the My Approvals page
    Then I am redirected to the login page

  Scenario: View requests assigned directly to me or to my roles
    Given I am signed in as a user with direct approval assignments and role-based approval assignments
    When I navigate to My Approvals
    Then I see all requests assigned directly to me or to my admin or volunteer roles
    And I do not see unrelated requests assigned to other reviewers
    And the list renders as a table on desktop and as cards on mobile

  Scenario: Filter My Approvals by status
    Given I am on the My Approvals page
    When I select "Pending", "Approved", "Declined", or "All" from the status filter
    Then the inbox updates to show only my assigned requests matching that status

  Scenario: Approve a pending request in-app
    Given I am viewing a pending request in My Approvals
    When I open the request details
    Then I see the structured request information and Approve and Decline actions
    And I do not see any delegation or reassignment controls
    When I optionally add notes and click Approve
    Then the request status updates to "Approved" and a confirmation message is shown

  Scenario: Decline a pending request with required notes
    Given I am inspecting a pending request in My Approvals
    When I attempt to decline without entering decision notes
    Then I see a validation error requiring a reason for declining
    When I enter a reason and submit the decline
    Then the request status updates to "Declined" and my decision notes are saved
