Feature: View Hello Carousel
  As a visitor, member, or kiosk operator
  I want to view and control the welcoming Hello Carousel presentation
  So that I can browse highlights manually, run an automatic slideshow, or display it cleanly in fullscreen

  Context: Business Rules
    - The carousel displays 8 predefined welcome slides in sequence
    - Autoplay is paused by default on initial load and advances every 4.5 seconds when enabled
    - Navigation supports wrap-around looping (advancing past slide 8 returns to slide 1, and going back from slide 1 wraps to slide 8)
    - Users can navigate via Previous/Next buttons, clickable slide indicator dots, a Restart button (returns to slide 1), touch swipe gestures, and keyboard shortcuts
    - Keyboard shortcuts: ArrowRight advances to the next slide, ArrowLeft returns to the previous slide, Space toggles autoplay (Play/Pause), and Escape exits fullscreen mode
    - Fullscreen mode displays the slides over a black background, locks underlying page scrolling, and adapts floating controls cleanly for landscape viewing
    - Clicking "Go Home" navigates to the home page and automatically exits fullscreen mode if active
    - If no slides are available, the carousel displays a clear empty state message instead of broken controls

  Scenario: Initial load of the carousel
    Given I navigate to the Hello Carousel page
    When the page finishes loading
    Then I see slide 1 of 8 predefined slides
    And autoplay is paused by default
    And I see controls for Previous, Next, Play/Pause, Restart, slide indicator dots, Fullscreen, and Go Home

  Scenario: Navigate slides with buttons, wrap-around looping, indicator dots, and Restart
    Given I am viewing slide 1 of the Hello Carousel
    When I click "Previous"
    Then the carousel wraps around to slide 8
    When I click "Next"
    Then the carousel wraps around to slide 1
    When I click the slide indicator dot for slide 5
    Then the carousel jumps directly to slide 5 and highlights the fifth indicator dot
    When I click the "Restart" button
    Then the carousel returns immediately to slide 1

  Scenario: Toggle 4.5-second autoplay
    Given I am viewing the Hello Carousel with autoplay paused
    When I click "Play"
    Then the carousel automatically advances to the next slide every 4.5 seconds
    When I click "Pause"
    Then automatic slide advancement stops on the current slide

  Scenario: Navigate using keyboard shortcuts and touch swipe gestures
    Given I am viewing the Hello Carousel
    When I press the ArrowRight key or swipe left on a touch screen
    Then the carousel advances to the next slide
    When I press the ArrowLeft key or swipe right on a touch screen
    Then the carousel returns to the previous slide
    When I press the Space key
    Then autoplay toggles between playing and paused

  Scenario: Enter and exit fullscreen mode with scroll lock and landscape floating controls
    Given I am viewing the Hello Carousel in normal mode
    When I click the "Fullscreen" button
    Then the carousel expands to fill the screen over a black background
    And background page scrolling is locked while fullscreen is active
    And in landscape orientation, controls float unobtrusively over the presentation
    When I press the Escape key or click "Exit Fullscreen"
    Then the carousel returns to normal mode and page scrolling is restored

  Scenario: Go Home automatically exits fullscreen mode
    Given I am viewing the Hello Carousel in fullscreen mode
    When I click the "Go Home" button
    Then fullscreen mode automatically exits
    And I am navigated back to the home page

  Scenario: Empty state when no slides are available
    Given no carousel slides are configured
    When I navigate to the Hello Carousel page
    Then I see a clear empty state message indicating that no slides are available to display
