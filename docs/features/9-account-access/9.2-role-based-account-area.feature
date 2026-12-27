Feature: Role-Based Account Areas
  As a signed-in member, assigned reviewer, or administrator
  I want to land in and access only the personal and operational areas appropriate for my identity and permissions
  So that I can view my own records, act on assigned approvals, or manage permitted workflows while unauthorized administrative areas stay hidden

  Context: Business Rules
    - Access to the Member Profile portal is matched automatically by comparing the signed-in user's email address (case-insensitively) against registered member records
    - Members with a matching profile see a read-only Member Profile portal displaying their member details, event registration history, service commitments, and attendance history
    - Signed-in users whose email does not match any registered member record do not see the Member Profile portal
    - Signed-in users without administrative approval access can use the "My Approvals" inbox to review and act on approval requests specifically assigned to them
    - Administrative areas and navigation links are governed by backend-verified role-based access control permissions
    - Any authenticated user (whether a standard member or an administrator lacking a specific permission) who attempts to open an unauthorized administrative page is redirected to the Not Found page to mask restricted routes

  Scenario: Signed-in member accesses their email-matched Member Profile portal
    Given I am signed in with an account email that matches a registered member record regardless of capitalization
    When I open "My Profile" from the navigation drawer
    Then I see my read-only member details, event history, service commitments, and service attendance history
    And I cannot view or edit another member's private profile

  Scenario: Signed-in user without a matching member record does not see Member Profile
    Given I am signed in with an email address that is not linked to any member record
    When I open the navigation drawer
    Then "My Profile" is not displayed
    And I can still use public hub features and any approvals assigned to me

  Scenario: Assigned reviewer accesses the My Approvals inbox
    Given I am signed in as a user without administrative approval access
    And I have pending approval requests assigned to me
    When I open "My Approvals" from the navigation drawer
    Then I see my assigned approval requests along with their details
    And I can review and act on the items assigned to me

  Scenario: Authorized administrator accesses permitted administrative areas
    Given I am signed in with an administrative role that grants access to Events and Members
    When I navigate to the Events or Members management areas
    Then the permitted pages load with the tools allowed by my role
    And navigation links reflect only the administrative areas I am permitted to use

  Scenario: Standard member visiting an administrative page sees Not Found
    Given I am signed in as a standard member with no administrative role
    When I attempt to visit any administrative URL directly
    Then I am redirected to the Not Found page
    And no "Access denied" banner reveals the existence of the administrative page

  Scenario: Administrator visiting an unpermitted administrative area sees Not Found
    Given I am signed in as an administrator whose role does not include Role Management or Audit Logs permissions
    When I attempt to visit the User Roles or Audit Logs page directly
    Then I am redirected to the Not Found page
    And my access remains limited to my role's granted permissions
