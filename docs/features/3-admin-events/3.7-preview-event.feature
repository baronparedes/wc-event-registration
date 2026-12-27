Feature: Event Preview
  As an admin
  I want to preview and interactively test an event's registration form before or after publishing
  So that I can verify field order, conditional logic, validation, audience visibility, and role capacity allotments without saving test submissions

  Context: Business Rules
    - Event Preview is accessible from the Events list, Event Edit page, and Configure Event Fields page
    - Preview lets admins interact with the registration form and run validation checks without creating or modifying real registrations
    - A status banner at the top clearly indicates the event's current state (Draft, Archived, Closed, or Open) and reminds the admin they are in preview mode
    - Conditional field visibility rules evaluate live as the admin enters test answers
    - Submitting inside Preview runs full validation (including Form Error Summary) and confirms simulated success without saving data
    - Admins can switch the Audience toggle between Member and Guest to inspect registrant applicability rules
    - In Member preview mode, admins can choose a Simulated Member Role to verify role-based option capacity allotments and availability

  Scenario: Preview a draft event without saving data
    Given an event is in Draft status with configured registration fields
    When I open Event Preview
    Then I see a status banner indicating the event is in Draft preview mode
    And I can fill out the form and click submit to test validation
    And no real registration record is created

  Scenario: Status banner reflects Draft, Archived, Closed, and Open states
    Given events exist in Draft, Archived, Published (Closed), and Published (Open) states
    When I open Event Preview for each event
    Then the preview displays the matching status banner for that event's current state

  Scenario: Test conditional visibility and form validation in Preview
    Given an event has conditional fields and required fields
    When I interact with trigger fields in Event Preview
    Then dependent fields show or hide immediately based on my test inputs
    When I submit with missing required fields
    Then the Form Error Summary displays the validation errors just as registrants would see them

  Scenario: Switch Audience toggle between Member and Guest
    Given an event has fields scoped to Members Only, Public Only, and All Registrants
    When I view Event Preview with the Audience toggle set to Member
    Then Member-scoped and All Registrants fields appear while Public-Only fields are hidden
    When I switch the Audience toggle to Guest
    Then Public-scoped and All Registrants fields appear while Member-Only fields are hidden

  Scenario: Simulate member role to check role capacity allotments
    Given an event has a select field with per-role capacity allotments
    And I am in Event Preview with the Audience toggle set to Member
    When I select a specific role in the Simulated Member Role selector
    Then the option availability and capacity display update to reflect that role's allotment
