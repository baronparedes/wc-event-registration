Feature: Admin Email Templates Management
  As a system administrator
  I want to manage, preview, and align email template mappings with our external email template provider
  So that notification emails can be updated without code deployments while ensuring reliable branded fallbacks

  Context: Business Rules
    - Access to the Email Templates settings page is restricted to authorized administrators
    - System event slugs must be unique and use lowercase letters, numbers, underscores, or hyphens
    - Each email template mapping includes a display name, a unique system slug, an external provider template ID, and optional expected dynamic variables
    - When editing an existing template mapping, the system slug is locked to preserve active system triggers
    - The platform maintains a standardized managed template catalog so every system notification slug aligns with its expected variable contract
    - Templates whose external template ID is still an unconfigured placeholder are clearly detected and flagged in the catalog so administrators know which templates still need external IDs linked
    - Whenever a queued notification uses a template whose external template ID is unconfigured or still a placeholder, the system automatically falls back to a standardized branded HTML email layout so emails are still delivered cleanly
    - Administrators can search templates by name, slug, external template ID, or variable name, and preview configured templates

  Scenario: Administrator views and searches the managed email template catalog
    Given I am signed in as an authorized administrator
    When I navigate to Settings → Email Templates
    Then I see the list of configured email templates displaying Name, System Slug, External Template ID, and Expected Variables
    And any managed templates still using an unconfigured placeholder ID are clearly flagged for attention
    When I enter a search term matching a template name, slug, or variable
    Then the list filters to show only matching templates

  Scenario: Administrator creates a new email template mapping
    Given I am on the Email Templates settings page
    When I click "New Template Mapping"
    And I enter a template name, external template ID, and expected dynamic variables
    Then a system slug is automatically generated from the template name
    When I submit the form
    Then the new template mapping is saved and appears in the catalog

  Scenario: Administrator updates an unconfigured placeholder template with a live provider template ID
    Given a managed notification template in the catalog is currently flagged as using a placeholder ID
    When I click "Edit" on that template
    Then the edit dialog opens with the template details populated and the "System Slug" field locked as read-only
    When I replace the placeholder ID with the live external template ID and verify its expected variables
    And I save the changes
    Then the template mapping updates and is no longer flagged as a placeholder

  Scenario: Administrator previews an email template
    Given I am viewing a configured template in the Email Templates catalog
    When I open the template preview
    Then I see a visual preview of how the template renders with sample placeholder values

  Scenario: System delivers a clean fallback email when a template ID is unconfigured
    Given a system notification is triggered for a managed template whose external template ID is still a placeholder or unconfigured
    When the notification email is dispatched
    Then the system automatically falls back to the standardized branded HTML email layout populated with the notification's content
    And the recipient still receives a well-formatted email without delivery failure
