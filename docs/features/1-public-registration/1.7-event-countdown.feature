Feature: Event Countdown Page
  As a visitor or member
  I want to view a dedicated Event Countdown page with live timer, details, QR code, calendar export, and shareable image
  So that I can build anticipation, save the event to my calendar, and share it with others

  Context: Business Rules
    - Published events have a dedicated Event Countdown page accessible from the Welcome Hub and direct links
    - The page displays the event cover photo (when configured), event title, date and time, location, and rich Markdown-formatted description
    - Before the event starts, a live countdown timer updates in real time showing remaining days, hours, minutes, and seconds
    - A "Scan to Register" QR code lets attendees scan with a mobile device to open the event registration page
    - Visitors can open an "Add to Calendar" dialog to add the event to their calendar application
    - Visitors can open a "Share Countdown" experience to generate and share or download a branded countdown image card
    - On the day the event starts (once the start time is reached), the timer transitions to a "The Event has Started" state
    - After the start day has passed, visitors opening the countdown page are automatically redirected to the homepage

  Scenario: View live countdown and event details before event starts
    Given a published event is scheduled in the future with a cover photo and Markdown description
    When I open the Event Countdown page
    Then I see a live countdown timer ticking down to the event start time
    And I see the event cover photo, title, schedule, location, and formatted description
    And I see a "Scan to Register" QR code linking to registration

  Scenario: Add event to personal calendar
    Given I am viewing the Event Countdown page
    When I click "Add to Calendar"
    Then an Add to Calendar dialog opens with calendar options
    And I can save the event schedule to my preferred calendar

  Scenario: Generate and share a Countdown image card
    Given I am viewing the Event Countdown page
    When I click "Share Countdown"
    Then a shareable countdown image card is rendered with the event cover photo and countdown details
    And I can download or share the image

  Scenario: Event reaches its start time on event day
    Given the current time reaches the event's start time on the event's start day
    When I view the Event Countdown page
    Then the countdown timer is replaced with "The Event has Started"
    And I can still access event details and registration if open

  Scenario: Automatic redirect to homepage after event start day
    Given an event's start day has already passed
    When I navigate to the Event Countdown page
    Then I am automatically redirected to the homepage
