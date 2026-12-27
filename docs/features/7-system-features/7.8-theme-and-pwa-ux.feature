Feature: Theme Preferences and PWA Pull-to-Refresh
  As a user on desktop or mobile
  I want to choose my preferred Light, Dark, or System appearance and use pull-to-refresh in the installed mobile app
  So that the interface is comfortable to read in any lighting and stays up to date with natural mobile gestures

  Context: Business Rules
    - The application supports three theme modes: Light, Dark, and System
    - System is the default theme mode, automatically following the operating system's appearance setting
    - Users can switch between Light, Dark, and System at any time; the chosen preference is saved and restored across future visits
    - Switching themes updates all surfaces, text, borders, and dialogs immediately without requiring a page reload
    - Exported and shared image cards remain light-themed regardless of the user's Dark Mode preference so shared graphics stay crisp and legible
    - When the application is installed as a mobile standalone web app, users can pull downward from the top of the screen to refresh the current page's data
    - Pull-to-refresh only activates when the page is scrolled to the very top so normal upward scrolling is never interrupted
    - Pull-to-refresh is automatically disabled while a modal dialog, drawer, or focused text input is active to prevent accidental refreshes during form entry or reading

  Scenario: Default System theme follows the user's device preference
    Given I am visiting the application for the first time with no saved theme preference
    And my device operating system is set to Dark appearance
    When the application loads
    Then the theme mode defaults to "System"
    And the interface renders in Dark Mode automatically

  Scenario: User manually selects Dark or Light mode and preference persists
    Given I am using the application
    When I open the theme selector and choose "Dark"
    Then the interface switches immediately to Dark Mode without reloading the page
    When I close the browser and return later
    Then my "Dark" theme preference is remembered and applied automatically

  Scenario: Shared image cards stay light-themed when Dark Mode is active
    Given I have enabled Dark Mode
    When I open a shareable summary or pass card and export or share it as an image
    Then the generated image renders with the clean light theme for consistent readability when shared externally

  Scenario: Mobile installed app user pulls down at top of page to refresh
    Given I am using the application installed as a standalone mobile app
    And the current page is scrolled to the very top
    And no modal dialog or text input is active
    When I pull downward past the refresh threshold and release
    Then a pull-to-refresh indicator appears
    And the page refreshes its data and settles smoothly back into place

  Scenario: Pull-to-refresh does not trigger when scrolled down the page
    Given I am using the installed mobile app
    And I have scrolled halfway down a long list
    When I swipe downward to scroll back toward the top
    Then the page scrolls normally without triggering pull-to-refresh

  Scenario: Pull-to-refresh is suppressed while a modal or text input is active
    Given I am using the installed mobile app
    And I have opened a dialog or focused a form input field
    When I pull downward on the screen
    Then pull-to-refresh does not activate
    And my open dialog or unsaved form input is not disrupted
