Feature: Browse Welcome Hub and Available Events
  As a visitor or signed-in member
  I want to browse the Welcome Hub homepage to see open events, forms, member requests, and announcements
  So that I can quickly find what is currently available, view upcoming events, or review past events

  Context: Business Rules
    - The homepage serves as the Welcome Hub organized into clear sections:
      - Hero banner featuring the Hello carousel when active slides exist
      - "Available Now" combining open events, open published forms, and member request cards (Excuse Request, plus Long Leave Request for verified non-kiosk members)
      - "Upcoming Events" showing published events whose registration has not yet opened
      - "Past Events" displayed as a compact list of closed published events for reference
      - Connected Apps section shown for signed-in non-kiosk users
      - Recruitment banner inviting visitors to explore volunteer opportunities
    - Only published events and currently open published forms appear on the Welcome Hub; draft, archived, upcoming forms, and closed forms are hidden
    - Event cards and form cards are visually distinguished by their icons and badges
    - Event cards display the event cover photo (when configured), title, description, location, registration dates, status badge, and a link to the Event Countdown page
    - Public visitors cannot see admin-only details such as duplicate policy or internal registrant counts

  Scenario: View the Welcome Hub sections as an unauthenticated visitor
    Given I am an unauthenticated visitor
    And there are published open events, open forms, upcoming events, and past events
    When I visit the homepage
    Then I see the Hello carousel banner if slides are configured
    And I see the "Available Now" section with open events, open forms, and the Excuse Request option
    And I see the "Upcoming Events" section with events not yet open for registration
    And I see the "Past Events" section rendered as a compact list
    And I see the Recruitment banner
    And I do not see the Connected Apps section or the Long Leave Request option

  Scenario: View member-only sections as a signed-in non-kiosk member
    Given I am signed in as a verified non-kiosk member
    When I visit the homepage
    Then I see the Long Leave Request option alongside Excuse Request, open events, and open forms in "Available Now"
    And I see the Connected Apps section

  Scenario: Kiosk session hides personal member-only cards
    Given I am signed in with a kiosk account
    When I visit the homepage
    Then I do not see the Long Leave Request option
    And I do not see the Connected Apps section

  Scenario: Inspect an event card and open the Event Countdown page
    Given a published event with a cover photo is displayed on the homepage
    When I look at the event card
    Then I see the cover photo, event title, description, location, registration dates, and status badge
    And I can click the countdown link to view the Event Countdown page

  Scenario: Open event available for immediate registration
    Given an event with registration currently open
    When I view the event in "Available Now"
    Then I see that registration is open
    And I can click to begin registration

  Scenario: Upcoming event registration not yet open
    Given an event whose registration window has not started yet
    When I view the event in "Upcoming Events"
    Then I see when registration opens
    And I cannot begin registration yet
    And I can still view the event countdown page

  Scenario: Past events displayed in a compact list
    Given published events whose registration windows have closed
    When I view the "Past Events" section
    Then the closed events appear in a compact list to conserve page space
    And registration actions are not available for them

  Scenario: No open events or forms available
    Given no published events or open forms are currently available
    When I visit the homepage
    Then I see a clear empty state message for unavailable sections
    And the page remains usable for other available hub actions
