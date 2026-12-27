Feature: Admin Settings Launchpad and System & Service Settings
  As an administrator
  I want a permission-filtered Settings Launchpad and a centralized System & Service Settings console
  So that I can easily discover the settings areas I am authorized to manage and configure staffing forecasts, scoring policies, service slots, and automated jobs

  Context: Business Rules
    - The Admin Settings Launchpad organizes settings destinations into clear functional categories
    - Each card on the Settings Launchpad is filtered dynamically by the signed-in administrator's granular permissions so administrators only see settings areas they are permitted to access
    - System & Service Settings is restricted to authorized administrators and is organized into four tabs:
      1. "Staffing & Forecast": Configures volunteer staffing targets, deficit thresholds, and forecast modeling parameters for Sunday services
      2. "Scoring & Leave Policy": Configures attendance rating scoring rules and volunteer long-leave policy thresholds
      3. "Roles & Time Slots": Configures recognized volunteer service roles and Sunday service time slots
      4. "Automated Jobs": Enables or disables scheduled background jobs and configures which administrative roles receive automated job alerts and summaries
    - Changes to System & Service Settings are validated before saving and immediately guide downstream Hub Calendar forecasts, schedules, and automated job executions

  Scenario: Administrator sees only permitted categories on the Settings Launchpad
    Given I am signed in as an administrator with permissions for Notifications and Recruitment Settings
    And my role does not have permission for Roles & Permissions or Audit Logs
    When I open the Settings Launchpad
    Then I see categorized cards for Notifications and Recruitment Settings
    And I do not see cards for Roles & Permissions or Audit Logs

  Scenario: Super Admin sees all categorized settings cards on the Settings Launchpad
    Given I am signed in as a Super Admin
    When I open the Settings Launchpad
    Then I see all categorized settings cards including System & Service Settings, Roles & Permissions, Audit Logs, Email Templates, Notifications, Connected Apps, and Recruitment Settings

  Scenario: Administrator updates Staffing & Forecast parameters
    Given I am signed in as an authorized administrator on Settings → System & Service Settings
    When I am on the "Staffing & Forecast" tab
    And I update the target volunteer counts or forecast parameters
    And I click "Save"
    Then the updated staffing and forecast settings are saved
    And a success confirmation message appears

  Scenario: Administrator configures Scoring & Leave Policy rules
    Given I am on the System & Service Settings page
    When I switch to the "Scoring & Leave Policy" tab
    And I adjust attendance rating thresholds or long-leave policy rules
    And I save the changes
    Then the updated scoring and leave policy settings are stored for future evaluations

  Scenario: Administrator manages Roles & Time Slots for Sunday services
    Given I am on the System & Service Settings page
    When I switch to the "Roles & Time Slots" tab
    And I add or update a volunteer service role or Sunday service time slot
    And I save the changes
    Then the updated service roles and time slots are saved and available in scheduling workflows

  Scenario: Administrator toggles Automated Jobs and configures recipient roles
    Given I am on the System & Service Settings page
    When I switch to the "Automated Jobs" tab
    And I toggle a scheduled job on or off
    And I update the list of administrative recipient roles for that job's notifications
    And I save the changes
    Then the updated job schedule state and recipient role settings are persisted
