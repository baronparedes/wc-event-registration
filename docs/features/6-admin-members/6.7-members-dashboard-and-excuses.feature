Feature: Members Analytics Dashboard and Excuses Directory
  As an admin
  I want to view member analytics and manage member excuses and long leaves from the Members workspace
  So that I can monitor volunteer health, commitment distribution, and upcoming absences in one place

  Context: Business Rules
    - The Members Analytics Dashboard is available under the Dashboard tab of the Members workspace
    - The dashboard displays high-level KPIs (such as total active members, volunteer counts, and participation metrics)
    - Visual breakdowns include Role Distribution, Age Demographics, a Sunday Commitment Heatmap across Sundays and time slots, and a Discipleship Group (DGroup) section
    - Admins can open dedicated drill-down modals from the dashboard:
      - Inactive Volunteers modal to inspect members with prolonged inactivity
      - Missing VMT Member modal to identify volunteers missing CCF VMT registration or status
      - Slot Attendees modal when clicking a cell in the Sunday Commitment Heatmap to view committed volunteers for that Sunday and slot
    - The Excuses & Leaves directory is available under the Excuses & Leaves tab of the Members workspace
    - The Excuses & Leaves tab displays summary KPI cards, filters by request type, status, and search query, and a direct link to the Approvals workspace for reviewing pending items

  Scenario: View Members Analytics Dashboard overview
    Given I am logged in as an admin on the Members page
    When I select the "Dashboard" tab
    Then I see member KPI summary cards
    And I see Role Distribution and Age Demographics visualizations
    And I see the Sunday Commitment Heatmap and Discipleship Group (DGroup) section

  Scenario: Inspect Inactive Volunteers and Missing VMT Member modals
    Given I am viewing the Members Analytics Dashboard
    When I click the Inactive Volunteers indicator
    Then the Inactive Volunteers modal opens listing members who have been inactive
    When I close it and click the Missing VMT Member indicator
    Then the Missing VMT Member modal opens listing volunteers missing CCF VMT status

  Scenario: Drill down into Sunday Commitment Heatmap via Slot Attendees modal
    Given I am viewing the Sunday Commitment Heatmap on the Members Analytics Dashboard
    When I click a specific Sunday and time slot cell (e.g., 1st Sunday 9AM)
    Then the Slot Attendees modal opens showing the volunteers committed to that Sunday and time slot

  Scenario: View and filter Members Excuses & Long Leaves directory
    Given I am logged in as an admin on the Members page
    When I select the "Excuses & Leaves" tab
    Then I see KPI cards summarizing excuse and long leave activity
    And I see a directory of filed excuse requests and long leaves
    When I filter by request type, status, or search by member name
    Then the directory updates to show only matching excuse or long leave records

  Scenario: Navigate from Excuses & Leaves to Approvals
    Given I am viewing the "Excuses & Leaves" tab on the Members page
    When I click the link to open Approvals
    Then I am taken to the Unified Approvals workspace to review and act on pending leave requests
