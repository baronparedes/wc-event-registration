Feature: Sunday Attendance Forecast
  As an administrator
  I want to view a monthly and weekly forecast of Sunday service attendance
  So that I can identify staffing deficits, anticipate volunteer turnup based on past attendance, and adjust schedules accordingly

  Context: Business Rules
    - The forecast calculates expected volunteer turnup based on scheduled commitments and historical attendance reliability
    - Volunteers are segmented into neutral reliability tiers: Regular, Occasional, Infrequent, and Excused
    - Forecasts can be filtered by month, by individual Sunday (1st Sunday, 2nd Sunday, etc.), and by role group (e.g., Usher, Prayer Coach, Backroom)
    - Monthly summary statistics display total monthly quota, expected turnup, and total needed volunteers
    - Administrators can toggle between a visual chart view and a tabular data view for each Sunday's forecast
    - The Configure Targets modal provides two tabs persisted system-wide:
      - Role Quotas: required volunteer headcount per role and per service slot (9AM, 12NN, 3PM)
      - Confidence Thresholds: system-wide thresholds defining the Regular, Occasional, and Infrequent reliability tiers
    - Administrators can export forecast data as CSV or share forecast summaries as image cards

  Scenario: Admin views the monthly attendance forecast
    Given I am on the Sunday Attendance Forecast page
    When the page loads
    Then I see a monthly summary bar showing Total Monthly Quota and Expected Turnup
    And I see a "Monthly Attendance Trend" chart mapping expected versus target staffing across all Sundays in the month
    And I see chronological forecast cards for each Sunday showing volunteer breakdowns across Regular, Occasional, Infrequent, and Excused tiers

  Scenario: Admin filters forecast by role group
    Given I am viewing the Sunday Attendance Forecast page
    When I select the "Usher" tab from the role group selector
    Then the monthly summary, trend chart, and Sunday cards update to display data strictly for "Usher" commitments
    And the "Individual Role Breakdown" section is hidden because a specific role is selected

  Scenario: Admin toggles forecast view between Chart and Table for a specific Sunday
    Given I am viewing a specific Sunday forecast card
    When I click the "Table" view toggle button
    Then the visual chart is replaced by a data table
    And the table displays columns for "SESSION", "TARGET", "SCHEDULED", "EXPECTED", and "VARIANCE"

  Scenario: Admin configures system-wide Role Quotas and Confidence Thresholds
    Given I am on the Sunday Attendance Forecast page
    When I click the "Configure Targets" button
    Then a two-tab modal opens with "Role Quotas" and "Confidence Thresholds" tabs
    When I adjust expected volunteer quotas per role and per service slot (9AM, 12NN, 3PM) under "Role Quotas"
    And I switch to "Confidence Thresholds" to review or update the thresholds for Regular, Occasional, and Infrequent tiers
    And I save the configuration
    Then the updated quotas and thresholds are persisted system-wide
    And the target, variance, and tier calculations on the forecast page update immediately

  Scenario: Admin exports attendance forecast as CSV
    Given I am viewing the Sunday Attendance Forecast page for a selected month
    When I click the "Export CSV" button
    Then a CSV file is downloaded containing the forecast summary and breakdown for the active selection

  Scenario: Admin shares the forecast as an image card
    Given I am on the Sunday Attendance Forecast page
    When I click the "Share Forecast" button
    Then a modal opens showing a preview of the forecast share card
    And I can download, copy, or share the forecast image based on my device capabilities
