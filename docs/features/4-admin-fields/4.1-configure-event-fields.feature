Feature: Configure Event Fields
  As an admin
  I want to design, organize, and refine registration form fields for each event
  So that I can collect accurate, structured information tailored to each event and audience

  Context: Business Rules
    - Events do NOT require registration fields to be published (zero-field events are supported)
    - Sixteen field types are supported: Text, Textarea, Number, Email, Phone, Select, Radio, Multi-Select, Multi-Select Toggle, Checkbox, Boolean, Date, Date & Time, Color Picker, Rating, and Required Approval
    - Each field has a unique field key (auto-generated from the label and immutable after creation), label, field type, required/optional setting, help text, display order, and type-specific configuration (options, date constraints, validation rules)
    - Fields support advanced configuration:
      - Conditional visibility rules: show a field only when another field equals a specific value
      - Registrant applicability: show a field to All Registrants, Members Only, or Public Guests Only
      - Unique key components: mark fields as part of the compound uniqueness key for events using "Allow Multiple with Update"
      - Date constraints: configure minimum and maximum allowed dates for Date fields
    - Admins can use "Add Questions with AI" to generate draft registration fields from a natural-language description
    - A "Preview" shortcut lets admins jump straight to Event Preview to test the configured form
    - Status-based restrictions:
      - Draft: Full editing allowed (add, edit, reorder, delete fields, change types and options)
      - Published: Adding fields, deleting fields, changing field types, and adding/removing options are locked to preserve data consistency; however, admins CAN still edit field labels, help text, registrant applicability, and option capacity limits
      - Archived: Read-only; no modifications allowed
    - Past registration answers remain preserved even if a field is later edited or removed in Draft

  Scenario: Add a new registration field to a draft event
    Given I am configuring fields for an event in Draft status
    When I click "Add Field"
    And I enter a label ("Dietary Preferences"), choose type "Select", add options ("Vegetarian", "Vegan", "None"), and add help text
    And I save the field
    Then the field is created with an auto-generated unique field key and appears in the field list

  Scenario: Configure conditional visibility on a field
    Given a draft event has a Select field "Bringing Guests?" with options "Yes" and "No"
    When I add a Number field "Number of Guests"
    And I configure a conditional visibility rule so it only appears when "Bringing Guests?" equals "Yes"
    And I save the field
    Then the field is marked as conditionally visible
    And registrants only see "Number of Guests" when they choose "Yes"

  Scenario: Configure registrant applicability and date constraints
    Given I am adding or editing a Date field on a draft event
    When I set registrant applicability to "Members Only"
    And I configure minimum and maximum allowed dates
    And I save the field
    Then only member registrants see the field
    And date selections outside the configured range are rejected

  Scenario: Mark fields as unique key components for Allow Multiple with Update
    Given an event uses the "Allow Multiple with Update" duplicate policy
    When I mark a field (such as "Participant Name") as a unique key component
    And I save the field
    Then repeat registrations with the same value update the matching record while distinct values create separate records

  Scenario: Generate registration fields using Add Questions with AI
    Given I am on the Configure Fields page for a Draft event
    When I click "Add Questions with AI" and describe the information I need to collect
    Then the AI suggests structured fields matching the supported field types
    And I can review, edit, and add the generated fields to the event

  Scenario: Edit allowed attributes on a published event while structural edits remain locked
    Given an event is in Published status
    When I navigate to Configure Fields
    Then actions to add new fields, delete fields, change field types, or alter option lists are locked
    And I can still update a field's label, help text, registrant applicability, and option capacity limits
    When I save those permitted updates
    Then the changes are saved without disrupting existing registration answers

  Scenario: Reorder and delete fields on a draft event
    Given a draft event has multiple configured fields
    When I reorder the fields and save
    Then the registration form displays fields in the updated order
    When I delete an unwanted field and confirm
    Then the field is removed from the form

  Scenario: Jump to Event Preview from Configure Fields
    Given I have configured fields for an event
    When I click the "Preview" shortcut on the Configure Fields page
    Then Event Preview opens so I can interactively test field order, conditional visibility, and validation
