Feature: View All Members
  As an admin
  I want to browse, search, and filter all members in the system
  So that I can manage member profiles, inspect contact readiness, and quickly access member tools

  Context: Business Rules
    - The Members workspace is organized into three tabs: Directory, Dashboard, and Excuses & Leaves
    - The Directory lists all members across the system and loads additional records automatically via infinite scroll
    - Admins can search members by full name, first name, last name, nickname, email address, or member ID (with debounced auto-search)
    - Admins can filter by Status: Active, Deleted, or All
    - Admins can filter by Contact Info: All Details, Verified Email, No Mobile Number, No Email, With Mobile Number, or With Email
    - A Clear button resets active search terms and filters back to defaults
    - An Actions menu provides member management tools: Set App Access, Export CSV, Upload CSV, and Sync Google Sheet
    - On desktop viewports, members are displayed in a table with columns: Avatar, Full Name (including nickname and CCF VMT badge when applicable), Member ID, Status, Last Activity, Email (with verified indicator), Phone (with quick contact buttons), Role, Category, Joined, and Actions
    - On mobile viewports, members are displayed as responsive cards showing key identity, status, contact, role, and quick actions
    - Total matching member count is displayed

  Scenario: View members directory on desktop
    Given I am logged in as an admin on a desktop device
    When I navigate to the Members page
    Then I see the Directory, Dashboard, and Excuses & Leaves tabs with Directory active
    And I see a table of members displaying Avatar, Full Name (with nickname and CCF VMT badge where applicable), Member ID, Status, Last Activity, Email (with verified indicator), Phone (with contact buttons), Role, Category, Joined, and Actions
    And I see the total member count

  Scenario: View members directory on mobile
    Given I am logged in as an admin on a mobile device
    When I navigate to the Members page
    Then I see members rendered as mobile cards instead of a desktop table
    And each card displays the member's avatar, name, nickname, role, status, contact information, and action options

  Scenario: Load more members with infinite scroll
    Given the Members Directory has more members than fit in the initial batch
    When I scroll to the bottom of the member list
    Then the next batch of members loads automatically without page-number controls
    And the newly loaded members append seamlessly to the list

  Scenario: Search members by name, nickname, email, or Member ID
    Given I am on the Members Directory tab
    When I enter a member's name, nickname, email address, or Member ID in the search box
    And I wait briefly for auto-search to run
    Then the list filters to show matching members (case-insensitive partial match)
    And the displayed member count reflects the filtered results

  Scenario: Filter members by status and contact info
    Given I am on the Members Directory tab
    When I select "Deleted" from the Status filter
    Then the list updates to display only soft-deleted members
    When I switch Status back to "Active" and select "No Mobile Number" from the Contact Info filter
    Then the list updates to show only active members missing a mobile number
    And I can switch Contact Info between All Details, Verified Email, No Mobile Number, No Email, With Mobile Number, and With Email

  Scenario: Clear active search and filters
    Given I have entered a search term and applied Status and Contact Info filters
    When I click the "Clear" button
    Then the search query and all filters reset to their default states
    And the default member directory list is displayed again

  Scenario: Access member management tools from the Actions menu
    Given I am on the Members Directory tab
    When I open the "Actions" menu
    Then I see options to:
      - Set App Access
      - Export CSV
      - Upload CSV
      - Sync Google Sheet
    And selecting an action opens the corresponding workflow or triggers the export

  Scenario: Switch between Directory, Dashboard, and Excuses & Leaves tabs
    Given I am on the Members page
    When I select the "Dashboard" tab
    Then I see the Members Analytics Dashboard
    When I select the "Excuses & Leaves" tab
    Then I see the Members Excuses & Long Leaves directory

  Scenario: Empty state when no members match filters
    Given I apply a search query or filter combination with no matching members
    When the list updates
    Then I see an empty state message indicating no members matched
    And I can clear filters or create a new member
