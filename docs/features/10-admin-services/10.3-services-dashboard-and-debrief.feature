Feature: Services Dashboard Overview and AI Weekly Debrief
  As an administrator
  I want to monitor live and historical Sunday service attendance across roles and slots and generate an AI weekly debrief
  So that I can evaluate volunteer turnout, drill into role attendance, and share leadership summaries quickly

  Context: Business Rules
    - The Services Dashboard Overview supports three reporting timeframes: Sunday (single service date), Month, and Annual
    - Live attendance counts update automatically in real time as volunteers check in during Sunday services
    - Metrics compare actual attendance against scheduled commitments across service slots (9AM, 12NN, 3PM) and volunteer roles
    - Admins can click into role attendance or commitment cards to drill down into the list of attending, absent, or excused volunteers
    - Admins can generate a shareable Dashboard image card for leadership updates
    - Admins can open the AI Weekly Debrief modal to generate a structured operational summary of the service week's attendance, highlights, and follow-up areas

  Scenario: View Services Dashboard across Sunday, Month, and Annual modes
    Given I am logged in as an administrator on the Services Dashboard
    When I view the default Sunday mode
    Then I see attendance metrics, slot breakdowns (9AM, 12NN, 3PM), and role participation for the selected Sunday
    When I switch to "Month" mode
    Then the dashboard aggregates attendance and commitment metrics across all Sundays in the selected month
    When I switch to "Annual" mode
    Then the dashboard displays full-year attendance trends and totals

  Scenario: Live real-time attendance updates during Sunday service
    Given I am viewing the Services Dashboard for today's Sunday service
    When volunteers check in at the service kiosk or RFID scanner
    Then the attendance counts and role breakdowns on the dashboard refresh automatically without reloading the page

  Scenario: Drill down into role attendance and commitments
    Given I am viewing the Services Dashboard
    When I click a specific role attendance or commitment breakdown item
    Then a drill-down modal opens displaying the volunteers in that role along with their attendance or commitment status

  Scenario: Share Services Dashboard as an image card
    Given I am viewing the Services Dashboard
    When I click "Share Dashboard"
    Then a preview modal renders a clean, shareable dashboard image card
    And I can download, copy, or share the image using my device's sharing options

  Scenario: Generate and review AI Weekly Debrief
    Given I am viewing the Services Dashboard for a Sunday service
    When I open the "AI Weekly Debrief" modal
    Then the system generates a readable debrief summarizing service turnout, notable role coverage, missed commitments, and recommended follow-ups
    And I can copy or review the debrief for ministry leadership reporting
