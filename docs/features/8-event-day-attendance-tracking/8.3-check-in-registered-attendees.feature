Feature: Check In Registered Attendees
  As authorized check-in staff (such as an Admin or Kiosk check-in operator)
  I want to check in registered attendees quickly by RFID scan, name, or email with local cache speed and live updates
  So that door check-in stays fast, reliable, and synchronized across check-in stations

  Context: Business Rules
    - Check-in access is granted to users with check-in operator permission (such as Admin and Kiosk roles)
    - Check-in supports RFID/member ID scan, name search, and email search across both registered members and public self-registered guests
    - A local attendee cache status bar indicates whether the event's attendee list is synced locally for near-instant lookups, along with cache status and refresh controls
    - Realtime check-in updates automatically synchronize newly checked-in attendees across open check-in stations
    - First check-in time is recorded as the official attendance time
    - Repeat scans or lookups of an already checked-in attendee do NOT overwrite their official check-in time
    - The check-in display shows attendee identity, registration details, and collected pre-event attendance details (such as table or area assignments)

  Scenario: Authorized Kiosk or Admin operator checks in an attendee by RFID scan
    Given I am signed in with check-in operator permission (such as the Kiosk role)
    And attendance tracking is enabled for an event
    And a registered attendee has not checked in yet
    When I scan the attendee's RFID badge
    Then the attendee is marked as checked in
    And their official check-in time is recorded
    And I see their identity, registration details, and pre-event attendance assignments

  Scenario: Check in an attendee by name or email search
    Given attendance tracking is enabled for an event
    When I search using part of an attendee's name or email
    And I select the matching attendee from the results
    Then the attendee is marked as checked in
    And I see confirmation with their official check-in time

  Scenario: Monitor local attendee cache status bar for fast lookup
    Given I open the event Check-In screen
    When the attendee list loads into the local cache
    Then the local attendee cache status bar shows the synced attendee count and ready status
    And I can manually refresh the cache if new registrations were just added

  Scenario: Receive realtime check-in updates across stations
    Given two check-in stations are open for the same event
    When Station A checks in an attendee
    Then Station B receives a realtime update reflecting that the attendee is already checked in

  Scenario: Prevent overwriting official check-in time on repeat scan
    Given an attendee was already checked in at 8:57 AM
    When I scan or select the same attendee again
    Then I see a notice that the attendee is already checked in
    And their official check-in time remains 8:57 AM

  Scenario: Disambiguate multiple search matches
    Given multiple registered attendees share similar names
    When I search by name
    Then I see a list of matching attendees with distinguishing details
    And check-in is only recorded after I explicitly select the intended attendee
