Feature: Track Attendance By Timeslot
  As check-in staff
  I want to record attendance for specific service timeslots manually or using Auto-Window Mode
  So that attendance is captured accurately per slot as well as in overall event totals

  Context: Business Rules
    - Timeslot attendance is optional per event and requires attendance tracking to be enabled
    - Slot-specific attendance is additive and does not replace overall attendance
    - Official first check-in time remains the authoritative event attendance time across repeated slot actions
    - When Auto-Window Mode is enabled with per-timeslot check-in windows:
      - The check-in screen automatically preselects the currently active timeslot
      - Unopened future timeslots are hidden until their check-in window opens
      - Check-in attempts outside any active timeslot window are blocked with a clear notice
    - When Auto-Window Mode is disabled, staff can manually pick any configured timeslot for the event

  Scenario: Check in attendee with a manually selected timeslot
    Given attendance tracking and timeslot attendance are enabled with slots 9AM, 12NN, and 3PM
    And Auto-Window Mode is disabled
    When I select the 12NN slot and check in an attendee
    Then overall attendance is recorded for the attendee
    And attendance is recorded for the 12NN slot

  Scenario: Auto-Window Mode preselects the active slot and hides unopened future slots
    Given timeslot attendance and Auto-Window Mode are enabled with check-in windows configured for 9AM, 12NN, and 3PM
    And the current time is within the 9AM check-in window
    When I open the Check-In screen
    Then the 9AM timeslot is preselected automatically
    And unopened future timeslots (12NN and 3PM) are hidden

  Scenario: Auto-Window Mode blocks check-in outside active windows
    Given timeslot attendance and Auto-Window Mode are enabled
    And the current time is outside all configured timeslot check-in windows
    When I attempt to check in an attendee
    Then check-in is blocked
    And I see a clear message indicating that no timeslot check-in window is currently open

  Scenario: Continue check-in without a timeslot on non-timeslot events
    Given attendance tracking is enabled and timeslot attendance is disabled
    When I check in a registered attendee
    Then check-in succeeds without requiring a timeslot
    And only overall attendance is recorded

  Scenario: Reject invalid timeslot selection
    Given timeslot attendance is enabled
    When a check-in is attempted with a timeslot not configured for the event
    Then check-in is rejected with guidance to use a valid event timeslot

  Scenario: Preserve official first check-in time across repeated slot check-ins
    Given an attendee already has an official first check-in time from the 9AM slot
    When the attendee is checked in again for the 12NN slot
    Then the 12NN slot attendance is recorded
    And the attendee's official first check-in time remains unchanged
