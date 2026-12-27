Feature: Export Attendance Data As CSV
  As an admin
  I want to export attendance data and dashboard check-in reports as CSV files
  So that post-event attendance reporting stays clear, standardized, and operationally useful

  Context: Business Rules
    - Attendance CSV export is separate from registration CSV export
    - Export is available only for events with attendance tracking enabled
    - Attendance CSV export is accessible from the Attendance Dashboard (for overall check-ins or per-timeslot check-ins) and event attendance operations
    - Downloaded CSV filenames follow the standardized convention: `{event}-attendance-{timestamp}.csv`
    - CSV includes attendee identity, attendance status, official check-in time, timeslot details (when applicable), and collected attendance field answers
    - Events with no check-ins yet still export a valid CSV containing column headers

  Scenario: Export attendance CSV with standardized filename
    Given attendance tracking is enabled for an event
    And attendance check-ins exist
    When I click "Export Attendance CSV"
    Then a CSV file is generated and downloaded automatically
    And the filename follows the format `{event}-attendance-{timestamp}.csv`

  Scenario: Export check-in data directly from the Attendance Dashboard
    Given I am viewing the Event Attendance Dashboard
    When I click the CSV export button on the dashboard
    Then the check-in records are downloaded as a CSV file with attendee identity, check-in timestamps, timeslot status, and attendance field details

  Scenario: Attendance CSV includes required columns
    Given I exported the attendance CSV
    When I open the file in a spreadsheet tool
    Then I see attendee identity columns, attendance status, official check-in time, and all configured attendance detail columns

  Scenario: Export with no attendance records yet
    Given attendance tracking is enabled for an event
    And no attendees have checked in yet
    When I export the attendance CSV
    Then a CSV file is downloaded containing only the column headers

  Scenario: Hide attendance export when attendance tracking is disabled
    Given attendance tracking is disabled for an event
    When I view the event's admin pages
    Then attendance export actions are not available
