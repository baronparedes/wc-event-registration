Feature: Configure Attendance Settings Per Event
  As an admin
  I want to enable attendance tracking, configure event-level check-in windows, and manage per-timeslot check-in rules
  So that event-day check-in tools are only available when needed and enforce accurate arrival windows

  Context: Business Rules
    - Attendance tracking is disabled by default for new events and is managed per event
    - Timeslot attendance is optional and can only be enabled when attendance tracking is enabled
    - Event-level Check-In Window Enforcement can be toggled on to restrict check-ins to configured arrival times
    - When timeslot attendance is enabled, admins can configure each timeslot with:
      - Slot label / slot time (for example, 9AM, 12NN, 3PM)
      - Optional "Opens At" and "Closes At" check-in window times per slot
    - Auto-Window Mode can be enabled for timeslot events so the check-in screen automatically preselects the currently active slot, hides unopened future slots, and blocks check-ins outside active windows
    - Saved attendance settings take effect immediately for check-in staff

  Scenario: Enable attendance tracking for an event
    Given I am managing an event in admin
    And attendance tracking is currently disabled
    When I enable attendance tracking and save
    Then attendance tools (Fields, Attendee Details, Check-In, and Attendance Dashboard) become available for that event
    And I see confirmation that attendance settings were saved

  Scenario: Configure event check-in window enforcement
    Given attendance tracking is enabled for an event
    When I enable check-in window enforcement and set the check-in window times
    And I save my changes
    Then check-in staff can only check attendees in within the configured window

  Scenario: Configure timeslots with per-slot check-in windows and Auto-Window Mode
    Given attendance tracking is enabled for an event
    When I enable timeslot attendance
    And I configure timeslots with their slot time, "Opens At" time, and "Closes At" time
    And I enable Auto-Window Mode
    And I save my changes
    Then the timeslots and their check-in windows are stored for the event
    And the check-in screen uses Auto-Window Mode during event day

  Scenario: Prevent timeslot toggle when attendance is disabled
    Given attendance tracking is disabled for an event
    When I attempt to enable timeslot attendance or check-in windows
    Then I am prompted to enable attendance tracking first
    And the dependent settings cannot be enabled until attendance tracking is turned on

  Scenario: Validate invalid per-slot window range
    Given I am configuring a timeslot check-in window
    When I set a slot's "Closes At" time earlier than its "Opens At" time and attempt to save
    Then I see a validation error explaining that the closing time must be after the opening time
    And the invalid settings are not saved
