Feature: Event Attendance Dashboard
  As an admin or event operations lead
  I want to view a live Event Attendance Dashboard with summary metrics, an all check-ins table, per-timeslot tabs, and CSV export
  So that I can monitor event-day turnout in real time and download post-event attendance reports

  Context: Business Rules
    - The Attendance Dashboard is available for events with attendance tracking enabled
    - Live summary metrics display key turnout figures (such as total registered attendees, total checked in, remaining not checked in, and check-in rate)
    - Summary metrics and check-in lists update in real time as attendees are checked in at the door
    - An "All Check-Ins" table displays checked-in attendees with their avatar, identity, registration type (member or public guest), official check-in time, and attendance details
    - When timeslot attendance is enabled for the event, per-timeslot tabs allow switching between "All Check-Ins" and individual timeslots to inspect slot-specific turnout and attendees
    - Admins can export attendance check-ins to CSV directly from the dashboard

  Scenario: View live check-in summary metrics on the Attendance Dashboard
    Given attendance tracking is enabled for an event with registered attendees
    When I open the Event Attendance Dashboard
    Then I see live summary metrics showing total registered, total checked in, remaining, and turnout percentage
    When another attendee is checked in at the door
    Then the summary metrics and check-ins list update automatically in real time

  Scenario: Inspect the All Check-Ins table
    Given attendees have checked in for an event
    When I view the "All Check-Ins" tab on the Attendance Dashboard
    Then I see a table of checked-in attendees with their avatar, name, registration source, official check-in time, and attendance details

  Scenario: Switch between per-timeslot tabs
    Given an event has timeslot attendance enabled with slots 9AM, 12NN, and 3PM
    And attendees have checked into different slots
    When I click the "12NN" timeslot tab on the Attendance Dashboard
    Then I see only the check-ins and turnout summary for the 12NN slot
    When I switch back to "All Check-Ins"
    Then I see the combined check-ins across the entire event

  Scenario: Export attendance records from the Attendance Dashboard
    Given I am viewing the Event Attendance Dashboard
    When I click "Export CSV"
    Then an attendance CSV file is downloaded for the event

  Scenario: Dashboard empty state before anyone checks in
    Given attendance tracking is enabled for an event
    And no attendees have checked in yet
    When I open the Event Attendance Dashboard
    Then summary metrics show zero checked in
    And the check-ins table displays a clear empty state message
