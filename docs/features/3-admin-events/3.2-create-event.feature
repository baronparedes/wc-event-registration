Feature: Create Event
  As an admin
  I want to create a new draft event manually or using Hub AI assistance
  So that I can configure event details, access rules, duplicate policies, and branding before publishing

  Context: Business Rules
    - New events are created in Draft status and are not visible to the public until published
    - Draft creation only requires Title and Slug; other fields (description, location, event dates, registration dates, cover photo) are optional while in Draft and can be completed before publishing
    - Slug is auto-generated from the title, can be customized, and must be unique
    - Four duplicate policies are supported:
      - Block: Prevent duplicate registrations
      - Allow Update: Permit re-registration to update existing responses
      - Allow Multiple: Permit multiple independent registrations
      - Allow Multiple with Update: Permit multiple registrations with updates matched by configured unique key fields
    - Public registration access can be set to: Members, Members + Public, or Public
    - Additional configurable event options include:
      - Allow Name Lookup (enables member lookup by name in addition to member ID)
      - Send Confirmation Email After Completion
      - Optional Cover Photo upload
    - Admins can use "Draft with Hub AI" to generate an event blueprint (details and suggested fields) from a plain-language prompt
    - Date validation ensures end date is not before start date and registration close is not before registration open when provided
    - After creating an event, the admin is returned to the Events list

  Scenario: Successfully create a draft event with minimal required fields
    Given I am logged in as an admin on the Create Event page
    When I enter an event Title ("Community Cleanup")
    Then the Slug auto-populates as "community-cleanup"
    When I leave optional details blank and click "Create Event"
    Then the event is saved in Draft status
    And I am returned to the Events list
    And I see a success confirmation message

  Scenario: Create an event with full settings and cover photo
    Given I am on the Create Event page
    When I fill in Title, Slug, Description, Location, Event Dates, and Registration Dates
    And I choose a duplicate policy from the four available policies
    And I set Public Registration Access to "Members + Public"
    And I enable "Allow Name Lookup" and "Send Confirmation Email After Completion"
    And I upload a Cover Photo
    And I click "Create Event"
    Then the draft event is created with all configured settings
    And I am returned to the Events list

  Scenario: Draft an event blueprint using Hub AI
    Given I am on the Create Event page
    When I open "Draft with Hub AI" and describe the event I want to run
    Then Hub AI generates a suggested event blueprint including title, description, settings, and registration fields
    And I can review, edit, and save the drafted event

  Scenario: Fail to create without Title or Slug
    Given I am on the Create Event page
    When I leave Title or Slug empty and click "Create Event"
    Then validation errors indicate the missing required fields
    And the event is not created

  Scenario: Reject duplicate event slug
    Given another event already uses the slug "annual-retreat"
    When I enter "annual-retreat" as the slug and submit
    Then I see an error indicating the slug is already in use
    And creation fails until I choose a unique slug

  Scenario: Validate event and registration date ranges when provided
    Given I am creating an event
    When I enter an event end date earlier than the start date or a registration close date earlier than the open date
    And I attempt to save
    Then I see a clear date validation error
    And the event is not created

  Scenario: Draft event remains hidden from public visitors
    Given I have created a new event in Draft status
    When a public visitor opens the Welcome Hub homepage
    Then the draft event does not appear in any public section
