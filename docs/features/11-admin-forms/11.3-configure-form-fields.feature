Feature: Configure Form Fields
  As an administrator with write access
  I want to configure the dynamic fields for a specific form
  So that I can control what questions are asked, who sees them, and what approvals are required

  Context: Business Rules
    - Forms support 14 field types: Text, Textarea, Number, Email, Phone, Select, Radio, Checkbox, Multi-Select, Date, Date & Time, Boolean, Rating (1 to 10), and Required Approval
    - Once a field is created, its field type cannot be changed
    - Fields can be marked as required or optional, toggled active or inactive, reordered, or deleted
    - Fields can have custom labels, display text, helper text, and type-specific validation rules
    - Fields can specify audience applicability (all respondents, members only, or public guests only)
    - Fields can define conditional visibility rules so a field only appears when another field matches a specific value
    - Required Approval fields support multiple approver targets, where each target is either a Specific User or a Role, and duplicate targets within the same field are prevented
    - Form status restricts field editing:
      - Draft forms allow adding, editing, reordering, toggling, and deleting fields, as well as generating questions with AI
      - Published forms disable adding new fields and only allow editing safe display properties such as labels, audience applicability, and display text
      - Archived forms are completely read-only
    - Administrators can use "Add Questions with AI" on draft forms to generate and insert new fields
    - A Preview shortcut lets administrators immediately test the configured fields in Form Preview

  Scenario: Access form fields configuration and preview shortcut
    Given I am an administrator with write access
    When I click "Fields" for a specific form on the Admin Forms page
    Then I am directed to the Form Fields configuration page for that form
    And I see the list of currently configured fields
    And I see a "Preview" shortcut to test the form layout and validation

  Scenario: Add a new field to a draft form
    Given I am on the Form Fields configuration page for a draft form
    When I choose to add a new field
    Then I can select from the 14 supported field types including Rating (1 to 10) and Required Approval
    And I can specify its label, display text, audience applicability, required status, validation rules, and optional conditional visibility rule
    And saving adds the field to the form

  Scenario: Configure a multi-approver Required Approval field
    Given I am adding or editing a Required Approval field on a draft form
    When I add an approver target set to a Specific User
    And I add another approver target set to a Role
    Then both approver targets are listed on the field
    When I attempt to add the same Specific User or Role a second time
    Then the system prevents adding the duplicate target

  Scenario: Edit an existing field without changing its type
    Given I am on the Form Fields configuration page for a draft form
    When I select an existing field to edit
    Then I can update its label, display text, audience applicability, conditional visibility rule, and validation rules
    And the field type is locked and cannot be changed after creation

  Scenario: Toggle field active state, reorder, or delete a field on a draft form
    Given I am on the Form Fields configuration page for a draft form
    When I toggle a field to inactive
    Then the field is hidden from respondents without losing its configuration
    When I reorder fields in the list
    Then the new display order is saved
    When I delete a field and confirm
    Then the field is removed from the form

  Scenario: Add questions using AI on a draft form
    Given I am on the Form Fields configuration page for a draft form
    When I click "Add Questions with AI" and describe the questions I want to collect
    Then the AI proposes structured fields matching the supported field types
    And I can review and add the suggested fields to the form

  Scenario: Restricted editing on a published form
    Given I am on the Form Fields configuration page for a published form
    Then the options to add new fields or use "Add Questions with AI" are disabled
    When I edit an existing field
    Then I can only update safe display properties such as its label, audience applicability, and display text
    And structural settings such as field type and data constraints remain locked

  Scenario: Read-only view on an archived form
    Given I am on the Form Fields configuration page for an archived form
    Then all field creation, editing, reordering, toggling, and deletion controls are disabled
    And I can only inspect the historical field configuration
