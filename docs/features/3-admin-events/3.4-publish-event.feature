Feature: Publish Event
  As an admin
  I want to review publish readiness and publish a draft event to the Welcome Hub
  So that members and guests can view the event and register when registration opens

  Context: Business Rules
    - Only Draft events can be published
    - An inline publish requirements checklist on the draft event shows which required publishing details are complete and which are still missing (such as title, slug, event dates, and registration dates)
    - Zero-field events (events with no custom registration fields) CAN be published; having registration fields is optional
    - Event start dates do not have to be strictly in the future, and registration closing date does not have to be strictly before the event start date (supporting same-day and on-site registration)
    - Publishing makes the event visible on the Welcome Hub and enables its Event Countdown and registration links
    - Publishing is reversible: a Published event can be returned to Draft status using "Restore to Draft"

  Scenario: Successfully publish a draft event when inline checklist requirements are met
    Given I am viewing a Draft event
    And all items in the inline publish requirements checklist are satisfied
    When I click "Publish Event" and confirm
    Then the event status changes to Published
    And I see a success message
    And the event becomes visible on the Welcome Hub

  Scenario: Publish a zero-field event
    Given I am viewing a Draft event with no custom registration fields configured
    And all required event details in the inline publish checklist are complete
    When I click "Publish Event" and confirm
    Then the event publishes successfully without requiring any registration fields

  Scenario: Publish an event with same-day or overlapping registration window
    Given I am viewing a Draft event whose registration closes during or after the event start time for on-site check-in
    And all required event details in the inline publish checklist are complete
    When I click "Publish Event" and confirm
    Then the event publishes successfully

  Scenario: Inline publish requirements checklist highlights missing details
    Given I am viewing a Draft event that is missing required details (such as registration dates or event dates)
    When I view the inline publish requirements checklist
    Then completed items are marked satisfied and missing items are clearly flagged
    And the "Publish Event" action is disabled until the missing items are filled in

  Scenario: Revert a published event back to Draft
    Given an event is currently Published
    When I choose "Restore to Draft" and confirm
    Then the event status returns to Draft
    And it is hidden from public visitors on the Welcome Hub
    And I can edit and re-publish it later
