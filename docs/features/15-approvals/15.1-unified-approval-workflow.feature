Feature: Unified Approval Workflow
  As a designated approver (such as a Service Leader of the Day, DGroup Leader, or assigned role holder)
  I want to review and decide on pending approval requests
  So that I can approve, endorse, or decline form registrations, long leave requests, and volunteer endorsements securely and efficiently

  Context: Business Rules
    - Unified approvals track requests across three request types: Form Registrations, Long Leave Requests, and DGroup Leader Endorsements
    - Requests can be assigned to a specific reviewer (by user account or email), to a role (where the first eligible role holder to decide resolves the request), or to multiple required approvers
    - External and email-notified reviewers receive a unique, time-limited review link that opens a secure review wizard without requiring login
    - Non-endorsement requests (Form Registrations and Long Leave Requests) use a 2-step review wizard: Step 1 (Request Details) followed by Step 2 (Decision & Notes, with an optional reviewer email field)
    - DGroup Leader Endorsements use a 3-step attestation wizard: Step 1 (Applicant Overview) → Step 2 (Attestation Questionnaire) → Step 3 (Endorse or Decline)
    - Signed-in reviewers can also review and decide on their assigned requests directly from the in-app My Approvals inbox without needing an email link
    - Declining any request requires providing a reason or note
    - Expired or invalid review links cannot be used to submit decisions
    - Every decision updates the approval status and records who made the decision and when
    - Administrators with write access can delegate pending requests to another reviewer from the Admin Approvals page

  Scenario: Reviewer approves a Form Registration or Long Leave Request via 2-step magic-link wizard
    Given a pending Form Registration or Long Leave Request exists with a valid review link
    When I open the review link
    Then I land on Step 1 (Request Details) showing the request title, requester information, summary, and "Pending" status
    When I continue to Step 2 (Decision & Notes)
    And I select Approve, optionally enter my reviewer email and notes, and submit
    Then I see a confirmation message that the request has been approved
    And the request status updates to "Approved"

  Scenario: DGroup Leader completes a 3-step endorsement attestation wizard
    Given a pending DGroup Leader Endorsement exists with a valid review link
    When I open the review link
    Then I land on Step 1 (Applicant Overview) showing the volunteer applicant's details and desired ministry role
    When I proceed to Step 2 (Attestation Questionnaire) and answer the required spiritual and character attestation questions
    And I proceed to Step 3 (Endorse / Decline) and choose to endorse the applicant
    Then I see a confirmation message that the endorsement was recorded
    And the endorsement status updates to "Approved"

  Scenario: Reviewer declines a pending request with required notes
    Given I am on the decision step of the review wizard for a pending request
    When I select Decline
    And I leave the decision notes empty and attempt to submit
    Then I see a validation error stating "Please provide a reason or note when declining a request."
    And the request remains "Pending"
    When I enter a clear reason in the decision notes and submit
    Then I see a confirmation message that the request has been declined
    And the request status updates to "Declined"

  Scenario: Role-based and multi-approver assignment resolution
    Given a request is assigned to a role held by multiple eligible reviewers
    When the first role holder approves or declines the request via their review link or My Approvals inbox
    Then that role assignment is resolved immediately and recorded under that reviewer
    And other holders of the same role can no longer submit a conflicting decision for that assignment
    And when a form requires multiple separate approvers, each assigned approver reviews their own approval request independently

  Scenario: Signed-in reviewer decides a request from in-app My Approvals
    Given I am signed in and have a pending request assigned to me or one of my roles
    When I open the in-app My Approvals inbox
    Then I can inspect and approve or decline the request directly without opening an email review link

  Scenario: Reviewer accesses an expired or invalid review link
    Given an approval request's review link has expired or is invalid
    When I open the review link
    Then I see a clear error message indicating that the link is invalid or expired
    And I cannot submit a decision

  Scenario: Authenticated administrator delegates a pending request
    Given I am a signed-in administrator with write access viewing a pending approval request
    When I reassign the request to a Service Leader of the Day
    Then the request's assigned reviewer is updated and a notification is sent to the newly assigned reviewer
