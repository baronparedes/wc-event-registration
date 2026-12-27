Feature: Security Hardening (Proof-of-Human Verification and Rate Limiting)
  As the platform
  I want to verify human interaction on public flows and enforce distributed rate limits on sensitive actions
  So that event registrations, public forms, lookups, and administrative endpoints stay protected against bots and abuse

  Context: Business Rules
    - Publicly accessible flows (such as public event registration, public form submissions, and anonymous member lookups) require proof-of-human verification before submission
    - Proof-of-human verification uses an embedded verification widget that adapts automatically to the user's active Light or Dark theme
    - Signed-in users with an active authenticated session bypass the proof-of-human verification widget so they enjoy a frictionless experience
    - Submitting a protected public flow without completing proof-of-human verification is blocked with a clear prompt to complete the check
    - Distributed rate limiting protects public and sensitive actions across all users and devices to prevent rapid-fire submissions, scraping, and brute-force abuse
    - When a rate limit is exceeded, the action is temporarily blocked and the user receives a friendly message with clear guidance on waiting before retrying

  Scenario: Anonymous visitor completes proof-of-human verification on a public flow
    Given I am not signed in
    And I am completing a public event registration or public form
    When the form loads
    Then I see the proof-of-human verification widget matching my current Light or Dark theme
    When I complete the verification check and submit the form
    Then the system validates my verification token and processes my submission normally

  Scenario: Anonymous visitor is blocked if proof-of-human verification is incomplete or expired
    Given I am not signed in on a public submission form
    When I click "Submit" without completing the proof-of-human verification check
    Then the submission is blocked
    And I see a clear message asking me to complete the human verification check before trying again

  Scenario: Signed-in user bypasses proof-of-human verification
    Given I am signed in with an active account session
    When I open an event registration page or form that normally requires proof-of-human verification for guests
    Then the proof-of-human verification widget is not required
    And I can submit my form directly without extra verification friction

  Scenario: Proof-of-human verification widget matches active theme preference
    Given I am an anonymous visitor with Dark Mode enabled
    When I open a public registration flow containing the verification widget
    Then the verification widget renders in its dark appearance so it remains legible and consistent with the page

  Scenario: Distributed rate limiting blocks excessive rapid requests with clear retry guidance
    Given a user or automated client sends repeated lookup or submission requests in a short period
    When the request volume exceeds the permitted threshold for that action
    Then subsequent requests are temporarily rejected
    And the user sees a clear, friendly message indicating that too many requests were made and advising them to wait before trying again

  Scenario: Rate-limited user can proceed normally after the cooldown window
    Given I previously triggered a rate limit on a public lookup or form
    When I wait until the cooldown window has elapsed
    And I retry my request with valid information
    Then my request succeeds normally
