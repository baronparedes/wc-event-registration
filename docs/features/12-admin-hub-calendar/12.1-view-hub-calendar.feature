Feature: View Hub Calendar
  As an administrator
  I want to view a monthly calendar of member schedules, staffing forecasts, milestones, and scheduled recruitments
  So that I can effectively oversee Sunday volunteer coverage, recruit readiness, and member life events

  Context: Business Rules
    - The calendar displays member service schedules specifically on Sundays (9AM, 12NN, 3PM)
    - Milestones (birthdays and wedding anniversaries) are shown on the exact dates they occur
    - Scheduled Recruitments (such as interviews, orientations, and observations) are displayed on the calendar for authorized recruitment reviewers and managers
    - The calendar provides distinct desktop (monthly grid) and mobile (weekly breakdown) views
    - Administrators can select a specific date to view detailed commitments, milestones, and scheduled recruitments
    - Detailed Sunday schedules segment volunteers into neutral reliability tiers: Regular, Occasional, Infrequent, and Excused, with interactive filtering by tier, role, and name search
    - Clicking a scheduled volunteer opens a Member Quick View dialog with key profile and contact details
    - The Volunteer Staffing Modeler evaluates per-slot (9AM, 12NN, 3PM) and All Sunday quotas against expected turnup, highlights staffing deficits, and provides the "View Recommendations" entry point to the Stand-In Recommender
    - Authorized admins can trigger the OIC Send Forecast notification action for a selected Sunday with a confirmation prompt
    - Recruitment reviewers and managers can click a scheduled recruitment to open applicant details, print all applicant info sheets via "Print All", and trigger "Send Reminders"
    - Administrators can export Sunday schedules (excluding internal numerical attendance scores) or monthly milestones as CSV, and share summaries as a shareable image card

  Scenario: Admin views the calendar on desktop and mobile
    Given I am authenticated as an administrator
    When I navigate to the Hub Calendar page on a desktop device
    Then I see a monthly calendar grid where Sunday cells show scheduled member counts and preview avatars, and milestone days show birthday and anniversary counts
    When I navigate to the Hub Calendar page on a mobile device
    Then I see a weekly breakdown for the current month where selecting a week displays each day's schedules and milestones

  Scenario: Admin navigates between months
    Given I am viewing the Hub Calendar for the current month
    When I click "Previous month", "Next month", or "Today"
    Then the calendar updates to the corresponding month or returns to the current month with today selected

  Scenario: Admin filters Sunday schedules by confidence tier, role, and search and opens Member Quick View
    Given I have selected a Sunday on the Hub Calendar
    When I view the detailed schedules grouped by time slot (9AM, 12NN, 3PM)
    Then volunteers are clearly categorized under Regular, Occasional, Infrequent, and Excused tiers
    When I interactively filter by a confidence tier (e.g., "Infrequent" or "Excused"), select a role, or search by name
    Then the displayed volunteer list updates immediately to match the active filters
    When I click on a volunteer in the schedule
    Then the Member Quick View dialog opens showing their key details and contact options

  Scenario: Admin uses the Volunteer Staffing Modeler and launches Stand-In Recommendations
    Given I have selected a Sunday on the Hub Calendar
    When I inspect the Volunteer Staffing Modeler
    Then I see per-slot (9AM, 12NN, 3PM) and All Sunday staffing quotas compared against expected turnup
    And any role or slot facing a staffing shortage is highlighted as a deficit card
    When I click "View Recommendations" on a deficit card
    Then the Stand-In Recommender modal opens for that Sunday, time slot, and role

  Scenario: Admin sends OIC Forecast notification with confirmation
    Given I have selected an upcoming Sunday on the Hub Calendar
    When I click the "Send Forecast" action for OICs
    Then a confirmation dialog appears summarizing the target Sunday notification
    When I confirm the action
    Then the OIC forecast notification is dispatched and a confirmation message is shown

  Scenario: Recruitment reviewer manages Scheduled Recruitments on the calendar
    Given I am authenticated as an administrator with recruitment reviewer or manager permissions
    And a selected date has Scheduled Recruitments
    When I view the Scheduled Recruitments section for that date
    Then I see the scheduled applicants and their recruitment stage
    When I click an applicant entry
    Then the applicant details view opens
    And I can click "Print All" to print all applicant info sheets for the day
    And I can click "Send Reminders" to dispatch reminders to scheduled applicants

  Scenario: Admin exports Sunday schedules, monthly milestones, and shareable image card
    Given I am viewing the Hub Calendar
    When I export the Sunday schedule for a selected Sunday
    Then a CSV file is downloaded containing scheduled volunteers, reliability tier, and turnup rate while excluding internal numerical scores
    When I export monthly milestones
    Then a CSV file of birthdays and anniversaries for the month is downloaded
    When I click to share the schedule or milestones as an image
    Then a shareable image card preview opens for downloading, copying, or sharing
