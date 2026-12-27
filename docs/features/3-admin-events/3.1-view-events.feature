Feature: View All Events
  As an admin
  I want to browse and search all events in a responsive list with quick management actions
  So that I can monitor, preview, duplicate, share, publish, or manage any event efficiently

  Context: Business Rules
    - Event list shows all events regardless of status (Draft, Published, Archived)
    - Each event displays key details: title, slug, status badge, registration dates, and contextual actions
    - Infinite scroll automatically loads additional events as the admin scrolls down (no page-number buttons or page-size dropdowns)
    - Admin can search events by title or slug with debounced filtering
    - Layout adapts responsively: a structured table on desktop viewports and stacked cards on mobile viewports
    - Contextual event actions include Edit, Publish, Archive, Restore to Draft, Preview, Duplicate Event, Share Countdown, Manage Fields, View Registrations, and Attendance tools (when enabled)

  Scenario: View all events in a responsive list
    Given I am logged in as an admin
    When I navigate to the Events page on a desktop viewport
    Then I see a table of all events with title, status badge, registration dates, and actions
    When I view the same page on a mobile viewport
    Then events are displayed as mobile cards with the same key information and actions

  Scenario: Load more events via infinite scroll
    Given there are more events than fit in the initial batch
    When I scroll to the bottom of the Events list
    Then the next batch of events loads automatically and appends to the list
    And no page-number pagination controls are needed

  Scenario: Search for events by title or slug
    Given I am on the Events page
    When I type a keyword matching an event title or slug into the search box
    Then after a brief debounce, the list filters to show matching events
    And clearing the search restores the full list

  Scenario: Open Preview, Duplicate Event, and Share Countdown actions
    Given I am viewing an event in the Events list
    When I inspect the available actions for that event
    Then I can open Event Preview to test the registration form
    And I can trigger Duplicate Event to clone the event into a new draft
    And for published events I can open Share Countdown to share or download a countdown card

  Scenario: Contextual actions for Draft, Published, and Archived events
    Given the Events list contains Draft, Published, and Archived events
    When I compare the available actions across rows
    Then Draft events offer Edit, Publish, Preview, Duplicate, and Field configuration
    And Published events offer Edit, Archive, Restore to Draft, Share Countdown, Preview, Duplicate, Fields, and Registrations
    And Archived events offer View, Restore to Draft, Duplicate, Fields, and Registrations

  Scenario: No events exist yet
    Given no events have been created
    When I navigate to the Events page
    Then I see an empty state message
    And I see a "Create Event" button to get started
