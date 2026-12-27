Feature: Member Lookup by ID or Name
  As a member or kiosk user registering for an event
  I want to verify my member profile automatically when signed in or manually by member ID or name
  So that I can confirm my identity and proceed to registration accurately

  Context: Business Rules
    - Member lookup is the first and mandatory step in member registration
    - Signed-in non-kiosk members automatically trigger lookup using their account credentials, displaying a "Verifying Registration Details" loading state before advancing directly to Step 2 (Confirm)
    - Kiosk accounts do not auto-lookup; they always require manual lookup so each attendee can scan or enter their own details
    - Manual lookup supports member ID by default; name lookup is only available when the event has "Allow Name Lookup" enabled
    - Lookup displays only essential identity details (such as member name and nickname) and protects against ID enumeration
    - Proof-of-human verification is required for unauthenticated and kiosk lookup sessions, and is skipped for signed-in non-kiosk members
    - Lookup is rate-limited to prevent abuse
    - If a member is not found, the system does NOT offer creating a new member profile; instead, if the event allows public registration, it offers switching to guest/public registration
    - Lookup checks for existing registrations and enforces the event's duplicate policy:
      - Block: Prevents proceeding if an active registration already exists
      - Allow Update: Allows proceeding to update the existing registration
      - Allow Multiple: Allows submitting a new independent registration
      - Allow Multiple with Update: Allows creating a new registration or updating a matching existing registration
    - Name lookup performs case-insensitive matching; if multiple members match, no list is revealed for privacy and the user is asked to enter their full registered name

  Scenario: Signed-in member auto-lookup advances to Step 2
    Given I am signed in as a non-kiosk member
    And I open an open event's registration page
    When the page loads
    Then I see a "Verifying Registration Details" loading state instead of the manual lookup form
    And proof-of-human verification is skipped
    And my profile is verified automatically
    And I advance directly to Step 2 (Confirm)

  Scenario: Kiosk session requires manual member lookup
    Given I am signed in with a kiosk account
    And I open an open event's registration page
    When the page loads
    Then auto-lookup does not run
    And I see the manual member lookup form in Step 1 (Scan)
    And proof-of-human verification is required before lookup

  Scenario: Unauthenticated member manually looks up profile by ID
    Given I am an unauthenticated user registering for an open event
    And my member ID exists in the system
    When I complete proof-of-human verification
    And I enter my member ID and submit the lookup
    Then my profile is verified with my name and nickname
    And I advance to Step 2 (Confirm)

  Scenario: Member with existing registration under Allow Update policy
    Given I have already registered for this event
    And the event's duplicate policy is set to Allow Update
    When my member profile is looked up
    Then I see a notice that I have an existing registration and can update my responses
    And I can proceed to Step 2 (Confirm) to update my registration

  Scenario: Member with existing registration under Allow Multiple policy
    Given I have already registered for this event
    And the event's duplicate policy is set to Allow Multiple
    When my member profile is looked up
    Then I can proceed to submit a new independent registration
    And I am not forced to overwrite my previous registration

  Scenario: Member with existing registration under Allow Multiple with Update policy
    Given I have already registered for this event
    And the event's duplicate policy is set to Allow Multiple with Update
    When my member profile is looked up
    Then I can proceed to Step 2 (Confirm) to submit a new registration or update a matching registration based on the event's uniqueness scope

  Scenario: Member with existing registration under Block policy
    Given I have already registered for this event
    And the event's duplicate policy is set to Block
    When my member profile is looked up
    Then I see a message indicating I have already registered and cannot register again
    And I cannot proceed to submit another registration

  Scenario: Member not found on an event allowing public registration
    Given I enter a member ID that does not exist in the system
    And the event allows public registration
    When I submit the lookup
    Then I see a "Member not found" message
    And I am NOT offered an option to create a new member profile
    And I am offered an option to continue with guest/public registration instead

  Scenario: Member not found on a members-only event
    Given I enter a member ID that does not exist in the system
    And the event is restricted to members only
    When I submit the lookup
    Then I see a "Member not found" message
    And I am NOT offered an option to create a new member profile
    And I am not offered guest/public registration

  Scenario: Look up member by name when enabled on the event
    Given the event has "Allow Name Lookup" enabled
    And I do not have my member ID available
    When I switch to name lookup
    And I enter my registered full name and submit
    Then my member profile is found and displayed
    And I advance to Step 2 (Confirm)

  Scenario: Name lookup hidden when disabled on the event
    Given the event has "Allow Name Lookup" disabled
    When I view Step 1 (Scan)
    Then the option to look up by name is not available
    And I must look up using my member ID

  Scenario: Name lookup returns multiple matches
    Given the event has "Allow Name Lookup" enabled
    And multiple members share a similar name
    When I search for a partial or common name
    Then no member list is displayed for privacy
    And I see a message asking me to enter my full registered name

  Scenario: Lookup is rate-limited
    Given I have performed repeated lookup attempts within a short period
    When I exceed the lookup rate limit
    Then I see a message telling me too many lookup attempts were made and to try again shortly
    And further lookups are temporarily blocked
