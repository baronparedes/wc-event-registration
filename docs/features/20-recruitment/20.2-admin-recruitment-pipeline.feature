Feature: Admin Recruitment Pipeline Management
  As an authorized recruitment team member (Reviewer, Manager, or Deployer)
  I want to inspect, schedule, coach, batch-process, print/share, and deploy volunteer applicants
  So that prospective and returning Welcome Center volunteers are thoroughly evaluated, equipped, and deployed

  Context: Business Rules
    - Role-Based Access & Permissions:
      - Read-only Recruitment Reviewers can access the Recruitment Pipeline, search and filter applicants, inspect all applicant details, print or share applicant info sheets, and export the recruitment CSV.
      - Recruitment Managers (e.g., Admin, Super Admin, VMT) have full pipeline management capabilities: scheduling and cancelling coaching sessions, batch scheduling orientation, batch completing steps, editing applicant profiles and photos, adding collaborative notes, archiving and restoring applications, managing DGroup endorsements, importing legacy recruitment CSVs, completing digital interview and evaluation forms, and managing recruitment settings.
      - Authorized Administrators with DGroup Endorsement Override permission can fill out and submit pending DGroup leader endorsement questionnaires on a leader's behalf with a mandatory audited justification reason.
      - Assigned Coaches, Interviewers, and Evaluators can access their assigned Steps 2 through 6 sessions via the My Assignments workspace, add step notes, and complete Step 2 digital interview forms and Step 5 role-based evaluation forms while those stages remain open.
      - Recruitment Deployers are authorized to execute final Step 9 deployment, promoting eligible applicants into active Welcome Center members.
    - Pipeline Navigation, Filtering, Search & Actions:
      - Reviewers can filter applicants by status (Active, Archived, On Hold, Deployed, Declined, Withdrawn, All), current step (Steps 1 to 9), and desired or confirmed role.
      - Reviewers can search applicants by name, nickname, email, phone number, or DGroup Leader name.
      - An Actions dropdown menu provides quick access to Export CSV (available to all reviewers), Import Legacy CSV (Recruitment Managers only), and Recruitment Settings (Recruitment Managers only).
      - Exporting CSV downloads the full 42-column canonical recruitment dataset with timestamps formatted in Manila time.
      - Direct deep-linking opens a specific applicant's review modal directly upon loading the Recruitment Pipeline (used by Hub Calendar schedule links and member reactivation flows).
    - Master-Detail Applicant Review Dialog:
      - Desktop view displays a collapsible left navigation sidebar uniting two sections: "9-Step Pipeline" (all 9 steps with live progress, Current, Parallel, Skipped, and Done indicators) and "Forms & Records" (Interview Form [hidden for orientation-only reactivations], Evaluation Form [hidden for IMT Support, VMT Support, and orientation-only reactivations], Biblical Survey with score badge, DGroup Endorsement with live status badge, Applicant Profile, and Transaction History with count badge).
      - Mobile view provides a compact section switcher bar below the applicant header that opens a slide-over navigation drawer, auto-closing upon selection, while the dialog scrolls naturally without trapped internal scrolling.
      - Active coaching steps (Steps 2 to 6) display a compact read-only session summary card with "Schedule Session", "Update Schedule", and "Cancel Schedule" actions; selecting a Sunday date and time and optional coach happens inside a dedicated scheduling sub-modal.
      - "Stage Outcome" controls (Complete Step, Repeat Step, and Return actions) remain hidden whenever required details are missing, showing only the actionable required-details checklist.
      - For Step 4 (Observation) and subsequent stages, both "Schedule Session" and "Stage Outcome" remain hidden while DGroup Leader endorsement is pending (excluding orientation-only reactivations) until approved by the leader or overridden in the DGroup Endorsement view.
      - Digital Interview Form (Step 2) and Role-Based Evaluation Form (Step 5): Managers and assigned reviewers can launch dedicated multi-step wizards to save drafts or submit structured checklists, role-specific criteria ratings, auto-computed score bands, and final recommendations.
    - Shareable & Printable Applicant Info Sheet:
      - Reviewers can open an Applicant Info Sheet from the review dialog to download or share a formatted image summary or print directly via browser print.
      - Reviewers can toggle optional sections on or off before downloading, sharing, or printing: Emergency Contact, 9-Step Pipeline Progress, and Biblical Survey Summary.
    - Collaborative Notes & Schedule Cancellation:
      - Recruitment Managers can add multiple timestamped notes at any step without overwriting prior notes; notes display the author's avatar, name, and simplified Manila timestamp.
      - Compact step header chips open dedicated dialogs for Past Attempts and Recruiter Notes to preserve screen density.
      - Cancelling a scheduled session clears both the scheduled date/time and assigned coach, returns the step to pending, and requires a cancellation reason that is appended to the step's notes thread.
    - Batch Orientation Scheduling:
      - Recruitment Managers can launch a 2-step Batch Orientation Scheduling dialog directly from the pipeline toolbar.
      - Step 1 filters eligible applicants by All Eligible, Unscheduled, or Already Scheduled and supports multi-selection.
      - Step 2 sets a Sunday orientation date and time along with an optional facilitator and schedules all selected applicants in one operation.
    - Batch Step Completion:
      - Recruitment Managers can batch-complete Steps 2 through 6 for scheduled applicants.
      - The batch completion flow supports assigning a reviewer or coach if any selected applicant is unassigned, recording shared completion notes, and applying a Step 4 endorsement override when authorized.
    - Multi-Endorsement Lifecycle & Leader Updates:
      - Only one endorsement request can be pending at a time per applicant.
      - The "Resend Endorsement Email" action is only visible for active applicants awaiting leader review, requires confirmation via a confirmation dialog in both DGroup Endorsement and Applicant Profile views, and is hidden once endorsed, declined, or deployed.
      - Authorized administrators with DGroup Endorsement Override permission can click "Override & Fill Out" on a pending endorsement in the DGroup Endorsement view to complete the attestation questions on the leader's behalf with a required override reason, displaying an Admin Override provenance banner once submitted.
      - Recruitment Managers can update DGroup Leader details via "Change DGroup Leader". Any pending request is superseded and a new link is sent. If the applicant was already endorsed, updating the leader resets the status to "Pending Leader Review", re-locks Step 4 and Step 9 until newly approved, preserves prior attestation records in Endorsement History, and re-enables resending.
      - When an endorsement is declined, Recruitment Managers can re-request endorsement to the same or updated leader with optional context notes while preserving the previous decline in Endorsement History.
    - Inactive Member Reactivation Badges & Streamlined Deployment:
      - Returning member applications display distinct badges on the pipeline and review modal: "Reactivation · Orientation" for orientation-only reactivations and "Reactivation · Full" for full recruitment reactivations.
      - Orientation-only reactivations start at Step 3 (Orientation), skip Steps 1–2, 4–8, and DGroup endorsement, and jump directly to Step 9 upon completing orientation.
      - Step 9 deployment for orientation-only reactivations is streamlined and preserves the returning member's existing RFID, CCF VMT record, profile photo, and Sunday service commitments.
    - Lifecycle & Archive Protection:
      - Recruitment Managers can archive active applicants with a required archive reason (appended to recruiter notes) and restore archived applicants at any time.
      - Deployed applicants cannot be archived; the archive action is hidden once deployed to preserve the active member audit trail.

  Scenario: Read-only Recruitment Reviewer inspects applicants and exports CSV
    Given I am signed in as a read-only Recruitment Reviewer
    When I navigate to the Admin Recruitment Pipeline page
    Then I see applicant summary metrics and the list of applicants matching the default "Active" filter
    And I can search, filter, and open any applicant's review dialog with sidebar navigation
    And I can open the Actions dropdown and click "Export CSV" to download the 42-column dataset
    But management actions such as scheduling, batch actions, profile editing, archiving, legacy import, and recruitment settings are hidden or disabled

  Scenario: Recruitment Manager uses the Actions dropdown for export, import, and settings
    Given I am signed in as a Recruitment Manager
    When I navigate to the Admin Recruitment Pipeline page
    And I open the "Actions" dropdown menu
    Then I see options for "Export CSV", "Import Legacy CSV", and "Recruitment Settings"
    When I click "Export CSV"
    Then a CSV file containing all 42 canonical recruitment columns with Manila timestamps is downloaded

  Scenario: Reviewer opens an applicant directly via a deep link
    Given I am signed in as an authorized Recruitment Reviewer
    When I follow a direct link to a specific applicant from the Hub Calendar or a reactivation flow
    Then the Admin Recruitment Pipeline loads with that applicant's review dialog automatically open

  Scenario: Recruitment Manager schedules and cancels a coaching session via the scheduling sub-modal
    Given I am signed in as a Recruitment Manager
    And I am inspecting an active applicant at Step 2 (Interview)
    When I click "Schedule Session" to open the scheduling sub-modal
    And I pick a Sunday date and time, leave the coach blank, and confirm the schedule
    Then the session summary card shows the scheduled date with an unassigned coach badge
    And "Stage Outcome" remains hidden until a coach is assigned
    When I click "Cancel Schedule", enter a required cancellation reason, and confirm
    Then the scheduled date and coach are cleared
    And the step status returns to pending
    And the cancellation reason is appended to the recruiter notes thread

  Scenario: Step 4 Observation blocks scheduling until DGroup endorsement is approved or overridden
    Given I am inspecting an active standard applicant at Step 4 (Observation)
    And the applicant's DGroup Leader endorsement is still pending
    When I view Step 4 in the applicant review dialog
    Then I see a pending DGroup Leader Endorsement notice
    And both "Schedule Session" and "Stage Outcome" are hidden
    When an administrator with DGroup Endorsement Override permission switches to "DGroup Endorsement", clicks "Override & Fill Out", completes the questionnaire with an override reason, and submits
    Then the endorsement status updates to "Endorsed" with an Admin Override provenance banner
    And Step 4 scheduling is unlocked

  Scenario: Assigned interviewer or evaluator completes structured digital forms from My Assignments
    Given I am assigned as the Step 2 interviewer or Step 5 evaluator for an active applicant
    When I open the My Assignments workspace and launch the Interview Form or Evaluation Form wizard
    And I complete the required checklist items or role-based criteria ratings and submit
    Then the submitted form summary and recommendation appear in the applicant's review dialog

  Scenario: Recruitment Manager batch-schedules Orientation in a 2-step dialog
    Given I am signed in as a Recruitment Manager on the Admin Recruitment Pipeline page
    When I click "Batch Schedule Orientation"
    Then a 2-step scheduling dialog opens showing eligible applicants
    When I filter the list using the "All Eligible", "Unscheduled", and "Already Scheduled" filters
    And I select multiple applicants and proceed to Step 2 of the dialog
    And I choose a Sunday date and time with an optional facilitator and confirm
    Then all selected applicants are scheduled for Step 3 (Orientation) in a single batch
    And each applicant's transaction history records the scheduled orientation session

  Scenario: Recruitment Manager batch-completes Steps 2 through 6 for scheduled applicants
    Given I am signed in as a Recruitment Manager
    And multiple active applicants have scheduled sessions for Step 4 (Observation)
    When I open the Batch Step Completion dialog and select those scheduled applicants
    And I assign a reviewer/coach for any unassigned applicants, enter shared completion notes, and apply an endorsement override where needed
    And I confirm the batch completion
    Then each selected applicant's step is marked complete with the assigned coach and shared notes
    And any endorsement override is recorded in the applicant's transaction history

  Scenario: Recruitment Manager repeats Step 4 Observation and records collaborative notes
    Given I am signed in as a Recruitment Manager
    And I am inspecting an active applicant at Step 4 (Observation)
    When I evaluate the session and choose to schedule another observation
    Then the applicant remains on Step 4 and the observation attempt counter increments
    When I open the "Notes" header chip and submit coaching feedback
    Then the new note is appended chronologically with my name, avatar, and simplified timestamp without overwriting earlier notes

  Scenario: Recruitment Manager edits applicant profile details and updates photo
    Given I am signed in as a Recruitment Manager
    And I am inspecting an active applicant on the "Applicant Profile" tab
    When I click "Edit Details", update the applicant's phone number and spiritual background, and save
    Then the updated details appear immediately across the review dialog and pipeline list
    When I update the applicant's headshot via file upload or live camera capture
    Then the applicant's profile photo updates immediately and is preserved for deployment

  Scenario: Recruitment Manager changes DGroup Leader or re-requests a declined endorsement
    Given I am signed in as a Recruitment Manager
    And an applicant has already been endorsed by their DGroup Leader
    When I click "Change DGroup Leader", acknowledge the reset warning, enter the new leader's details, and confirm
    Then a new endorsement invitation is dispatched to the new leader
    And the applicant's endorsement status resets to "Pending Leader Review"
    And previous attestation answers are preserved in Endorsement History
    And Step 4 (Observation) and Step 9 (Deployment) gates are re-locked until newly approved
    And the "Resend Endorsement Email" action is re-enabled

  Scenario: Recruitment Manager archives and restores an active applicant
    Given I am signed in as a Recruitment Manager
    And I am inspecting an active applicant
    When I click "Archive", provide a required archive reason, and confirm
    Then the applicant status changes to "Archived" and the reason is recorded in recruiter notes
    And an archived banner appears with a "Restore Applicant" option
    When I click "Restore Applicant" and confirm
    Then the applicant status returns to "Active"

  Scenario: Deployed applications cannot be archived
    Given I am inspecting a volunteer whose application status is "Deployed"
    When I view the applicant review dialog
    Then the "Archive" action is hidden so the deployed volunteer's audit trail is preserved

  Scenario: Recruitment Deployer completes standard Step 9 deployment
    Given I am signed in with Recruitment Deployment permission
    And I am inspecting an applicant who has completed Steps 1 through 8 with valid endorsement or override
    When I verify the assigned RFID and Sunday service commitments and confirm "Deploy Volunteer"
    Then the applicant is promoted to an active Welcome Center member with their profile photo, RFID, and Sunday commitments
    And the application status transitions to "Deployed"

  Scenario: Recruitment Deployer completes streamlined Step 9 deployment for an orientation-only reactivation
    Given I am signed in with Recruitment Deployment permission
    And I am inspecting a returning member's application badged "Reactivation · Orientation"
    And the applicant has completed Step 3 (Orientation) and jumped directly to Step 9
    When I confirm "Deploy Volunteer"
    Then the returning member is reactivated in a streamlined deployment
    And their existing RFID, CCF VMT registration, profile photo, and Sunday service commitments are preserved without requiring re-entry

  Scenario: Reviewer generates a shareable or printable Applicant Info Sheet
    Given I am inspecting an applicant in the review dialog
    When I open the "Applicant Info Sheet" option
    Then I see a formatted summary card for the applicant with toggles for "Emergency Contact", "9-Step Pipeline Progress", and "Biblical Survey Summary"
    When I toggle sections on or off
    Then the preview updates immediately to include only the selected sections
    And I can download or share the info sheet as an image or print it directly using browser print
