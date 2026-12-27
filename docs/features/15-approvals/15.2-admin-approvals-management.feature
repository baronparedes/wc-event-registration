Feature: Admin Approvals Management
  As an administrator
  I want to view, filter, inspect, delegate, and decide on approval requests across the hub
  So that I can keep form registrations, long leave requests, and volunteer endorsements moving while respecting reviewer assignments and role protections

  Context: Business Rules
    - The Admin Approvals Management page displays summary metric cards alongside the list of approval requests
    - Status filter options are "Pending" (default), "Approved", "Declined", and "All"
    - Entity type filter options are "Form Registrations", "Long Leave Requests", and "Endorsements"
    - Administrators can search requests by requester name, email, or request title
    - Each request row or mobile card displays the requester's avatar, request title, entity type, assignment, status, and timestamp
    - Inspecting a request displays structured sections tailored to its entity type (form answers, leave dates and reason, or applicant overview and attestation details)
    - Declining any request requires providing decision notes
    - Admin Override Guard: when a write administrator decides a pending request assigned to another reviewer, they must explicitly click "Override", review the "Overriding Assigned Approver" warning banner, and confirm via "Override & Approve" or "Override & Decline"
    - Super Admin Protection: non-super-admins cannot approve, decline, override, or reassign requests assigned to a Super Admin role or Super Admin user
    - Read-only administrators cannot delegate requests and can only approve or decline requests assigned directly to themselves or their roles
    - The interface adapts to desktop table view and mobile card view

  Scenario: View pending approval requests and summary metrics
    Given I am a signed-in administrator
    When I navigate to the Admin Approvals Management page
    Then I see summary metric cards for approval counts
    And the status filter defaults to "Pending"
    And I see requests listed in a table on desktop or cards on mobile with requester avatars, titles, entity types, assignments, and timestamps

  Scenario: Filter by status, entity type, and search term
    Given I am on the Admin Approvals Management page
    When I switch the status filter between "Pending", "Approved", "Declined", and "All"
    And I filter by an entity type ("Form Registrations", "Long Leave Requests", or "Endorsements")
    And I search by a requester's name, email, or request title
    Then the list updates to show only matching requests

  Scenario: Inspect structured request details
    Given I am on the Admin Approvals Management page
    When I open a Form Registration, Long Leave Request, or Endorsement request
    Then a detail modal opens with structured sections relevant to that entity type
    And I see the requester's profile, current reviewer assignment, and—if already decided—the decision outcome, reviewer, and notes

  Scenario: Admin overrides an assigned approver with explicit override guard
    Given I am an administrator with write access inspecting a pending request assigned to another reviewer (not a Super Admin)
    Then direct approve and decline actions are guarded behind an "Override" button
    When I click "Override"
    Then I see the "Overriding Assigned Approver" warning banner
    And I see the "Override & Approve" and "Override & Decline" buttons
    When I enter optional notes and click "Override & Approve" (or enter required notes and click "Override & Decline")
    Then the decision is recorded and the request status updates accordingly

  Scenario: Super Admin Protection blocks non-super-admins from acting on Super Admin assignments
    Given I am an administrator who is not a Super Admin
    And a pending request is assigned to a Super Admin user or the Super Admin role
    When I inspect that request
    Then the approve, decline, override, and delegation controls are blocked with a protection notice
    And I cannot decide or reassign the request

  Scenario: Admin delegates a pending request to a Service Leader of the Day
    Given I am an administrator with write access inspecting a pending request not protected by Super Admin assignment
    When I select a Service Leader of the Day from the delegation dropdown
    And I click "Assign & Notify"
    Then the request is reassigned to the selected Service Leader
    And a notification is sent and the updated assignment appears in the request details

  Scenario: Read-only administrator permissions on Admin Approvals
    Given I am a read-only administrator viewing the Admin Approvals Management page
    When I inspect a pending request assigned to someone else
    Then I cannot delegate, override, approve, or decline the request
    When I inspect a pending request assigned directly to me or one of my roles
    Then I can approve or decline the request, while delegation remains unavailable
