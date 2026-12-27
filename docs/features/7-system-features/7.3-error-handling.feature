Feature: Error Handling and User Feedback
  As a user or administrator
  I want clear, actionable error messages, validation summaries, and graceful recovery screens
  So that I understand what went wrong and can quickly fix issues without encountering technical jargon or broken pages

  Context: Business Rules
    - All user-facing errors are written in plain, helpful language with no stack traces, internal identifiers, or technical error codes
    - Form validation displays inline messages beneath each invalid field and highlights the affected input
    - When a form submission fails validation, a Form Error Summary banner appears displaying the total error count, a clear list of issues, and a one-click "Jump to first error" action that focuses and scrolls to the first invalid field
    - Service, network, and operational errors are surfaced through toast notifications or contextual alert banners rather than silent failures
    - Rate-limit violations display a clear, non-blaming message explaining that too many requests were made and advising the user to wait before trying again
    - Unexpected application crashes are caught by an error boundary that displays a friendly fallback card with recovery actions instead of a blank screen
    - Async actions display loading indicators and disable duplicate submission triggers while in progress
    - Offline status is surfaced clearly when internet connectivity is lost
    - Error messages never expose sensitive personal data or internal system details

  Scenario: Form validation displays inline errors and Form Error Summary banner
    Given I am completing a registration or administrative form with multiple required fields
    When I leave required fields blank or enter an invalid email format
    And I click "Submit"
    Then the form is not submitted
    And each invalid field is highlighted with a clear inline error message beneath it
    And a Form Error Summary banner appears showing the total number of validation errors

  Scenario: User uses one-click Jump to first error from the Form Error Summary banner
    Given I have attempted to submit a long form with validation errors
    And the Form Error Summary banner is visible
    When I click "Jump to first error"
    Then the page scrolls smoothly to the first invalid field
    And keyboard focus moves directly to that field so I can correct it immediately

  Scenario: Service or network error displays a friendly toast notification
    Given I submit a form or trigger an administrative action
    When the request fails due to a temporary server or network error
    Then I see a clear toast notification explaining that the action could not be completed and suggesting I try again
    And no stack trace, internal code, or technical jargon is displayed
    And my entered form inputs remain intact so I can retry manually

  Scenario: Duplicate registration or business rule conflict displays actionable guidance
    Given I attempt to register again for an event that does not allow duplicate registrations
    When the submission is rejected
    Then I see a clear explanation that I am already registered and updates are not permitted
    And I am given guidance on how to get assistance if I need a change

  Scenario: Rate-limit exceeded displays clear retry guidance
    Given I have made too many rapid lookup, submission, or authentication requests
    When the platform rate limit is triggered
    Then I see a friendly notification stating that too many requests were made and asking me to wait a moment before trying again
    And the message does not blame me or expose internal throttling details

  Scenario: Loading state prevents duplicate submissions
    Given I am submitting a form
    When I click "Submit"
    Then a loading indicator appears on the action button
    And the submit button is disabled until the request finishes
    And I cannot accidentally trigger duplicate submissions

  Scenario: Offline banner warns user when connection is lost
    Given I am using the application
    When my device loses internet connectivity
    Then an offline warning banner informs me that I am currently offline and some actions may be unavailable
    And previously loaded content remains readable where supported

  Scenario: Unhandled application error displays a friendly fallback card
    Given an unexpected error occurs while rendering a page or component
    When the error boundary catches the failure
    Then I see a friendly fallback error card instead of a blank screen
    And I am offered clear recovery actions such as refreshing or returning to safety
    And no internal stack traces or sensitive details are exposed

  Scenario: Successful action displays confirmation feedback
    Given I complete a valid submission or administrative update
    When the operation succeeds
    Then I see a confirmation toast notification summarizing the outcome
    And the toast dismisses automatically after a short delay
