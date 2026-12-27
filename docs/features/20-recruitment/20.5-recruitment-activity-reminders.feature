Feature: Recruitment Activity Reminders
  As a Recruitment Manager or System Administrator
  I want automated and on-demand reminders sent for upcoming scheduled recruitment activities
  So that applicants, assigned coaches, and ministry leaders stay informed and prepared for scheduled interviews, orientations, observations, and evaluations

  Context: Business Rules
    - Automated Job Configuration:
      - Recruitment activity reminders are configured in System Settings under Automated Jobs.
      - Administrators can enable or disable the automated reminder schedule.
      - Administrators can select which leadership roles receive the summary digest of upcoming scheduled recruitment activities.
    - Notification Channels & Recipients:
      - When triggered (either on schedule or manually), reminders are dispatched across email, push notifications, and in-app notifications as applicable to each recipient group:
        - Scheduled Applicants: Receive reminders of their upcoming scheduled recruitment session details.
        - Assigned Coaches / Reviewers: Receive reminders listing the applicants and sessions assigned to them.
        - Configured Leadership Digest Roles: Receive a consolidated digest of all upcoming scheduled recruitment activities.
    - Manual Trigger from Hub Calendar:
      - Recruitment Managers can manually trigger recruitment activity reminders directly from the Hub Calendar for upcoming scheduled recruitment sessions.
      - Read-only Recruitment Reviewers and unauthorized users cannot manually trigger reminder dispatches.

  Scenario: Administrator configures recruitment activity reminders in System Settings
    Given I am signed in as a System Administrator
    When I navigate to System Settings and open the "Automated Jobs" section
    Then I see the configuration panel for Recruitment Activity Reminders
    When I enable the automated reminder job and select the leadership roles to receive the digest
    And I save the configuration
    Then the updated schedule state and digest recipient roles are saved for future reminder runs

  Scenario: Automated reminders dispatch notifications for upcoming recruitment activities
    Given Recruitment Activity Reminders are enabled in System Settings
    And there are upcoming scheduled recruitment sessions with assigned coaches and applicants
    When the scheduled reminder job runs
    Then scheduled applicants receive reminders for their upcoming sessions
    And assigned coaches receive reminders for the sessions assigned to them
    And members holding the configured leadership digest roles receive a summary digest across email, push, and in-app notifications

  Scenario: Recruitment Manager manually triggers reminders from the Hub Calendar
    Given I am signed in as a Recruitment Manager
    And I am viewing the Hub Calendar with upcoming scheduled recruitment activities
    When I click the manual trigger action to send recruitment activity reminders and confirm
    Then reminders are dispatched to scheduled applicants, assigned coaches, and configured digest recipient roles
    And I see a confirmation summary indicating that reminders were sent

  Scenario: Automated reminders do not run when disabled in System Settings
    Given Recruitment Activity Reminders are disabled in System Settings under Automated Jobs
    When the scheduled reminder window arrives
    Then no automated reminder emails, push notifications, or in-app notifications are dispatched

  Scenario: Read-only Recruitment Reviewer cannot manually trigger recruitment reminders
    Given I am signed in as a read-only Recruitment Reviewer without Recruitment Management permission
    When I view the Hub Calendar
    Then the manual trigger action for sending recruitment activity reminders is not available

  Scenario: Manual trigger handles periods with no upcoming recruitment activities gracefully
    Given I am signed in as a Recruitment Manager on the Hub Calendar
    And there are no upcoming scheduled recruitment activities in the reminder window
    When I trigger recruitment activity reminders
    Then no notifications are sent
    And I see a clear message indicating there are no upcoming scheduled recruitment activities to remind
