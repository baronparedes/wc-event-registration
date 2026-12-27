Feature: Infinite Scroll Pagination
  As an administrator
  I want large lists of records to load automatically in batches as I scroll
  So that pages open quickly and I can browse through long datasets smoothly on both desktop and mobile

  Context: Business Rules
    - Paginated administrative data views (including Events, Members, Member Registrations, Public Registrations, and Audit Logs) use infinite scroll pagination
    - An initial batch of records loads immediately when the view opens
    - As the user scrolls near the bottom of the list, the next batch of matching records is fetched automatically and appended to the existing list
    - A clear loading indicator appears at the bottom of the list while the next batch is being fetched
    - Once all matching records have been loaded, an end-of-list indicator confirms there are no additional records to load
    - Changing a search term, filter selection, or sort order resets the list and fetches fresh matching results from the beginning
    - Active search queries, filters, and sort orders are preserved across all automatically loaded batches
    - Infinite scroll works consistently across desktop table layouts and mobile card layouts
    - Empty result sets display a clear empty-state message with no scroll loader

  Scenario: Initial batch loads when opening an administrative list
    Given I am an authorized administrator viewing a large list such as Members or Event Registrations
    When the page loads
    Then the first batch of matching records is displayed immediately
    And the page remains responsive without loading the entire dataset at once

  Scenario: Next batch loads automatically when scrolling near the bottom
    Given I am viewing an administrative list that has more matching records available
    When I scroll down near the bottom of the list
    Then a loading indicator appears below the current items
    And the next batch of records is fetched and appended smoothly below the existing items
    And my scroll position is preserved without jumping back to the top

  Scenario: End-of-list indicator appears after all records are loaded
    Given I have scrolled through an administrative list until the final batch is fetched
    When no additional matching records remain
    Then the loading indicator disappears
    And an end-of-list indicator confirms that all matching records have been shown

  Scenario: Search and filter changes reset the list cleanly
    Given I have scrolled through several batches of the Members list
    When I enter a search term or apply a status filter
    Then the previously scrolled items are cleared
    And the list resets to the first batch of records matching the new search or filter
    And scrolling further loads only additional records that match the active criteria

  Scenario: Empty result set displays an empty state without a scroll loader
    Given I apply a search query or filter that matches zero records
    When the list finishes loading
    Then I see a clear empty-state message indicating no matching records were found
    And no infinite-scroll loading or end-of-list indicator is shown

  Scenario: Infinite scroll works smoothly on mobile card views
    Given I am viewing an administrative list on a mobile device
    When I scroll through the stacked mobile cards toward the bottom of the screen
    Then the next batch of cards loads automatically with a bottom loading indicator
    And I do not need to tap small page-number buttons

  Scenario: Error loading an additional batch preserves already-loaded items
    Given I have already loaded the first batch of records in an administrative list
    When a temporary network error occurs while fetching the next batch on scroll
    Then the previously loaded records remain visible on screen
    And I see an error notice so I can retry loading more items once connectivity recovers
