Feature: App Notifications and Broadcasting
  As an administrator
  I want to compose, preview, and broadcast multi-channel announcements via push and email to targeted audiences
  So that I can deliver timely updates, event advisories, and operational communications with clear reach visibility

  Context: Business Rules
    - The Notification Broadcasting console is located under Settings → Notifications and is restricted to authorized administrators
    - Administrators can toggle Push and Email delivery channels independently or together; both Push and Email are enabled by default, and at least one channel must be selected
    - Supports four target audiences:
      1. All Users: Mass broadcast sent to every registered member
      2. Specific Roles: Multi-role selection combining the dynamic list of configured administrative roles and member or volunteer service roles
      3. Specific User: Autocomplete search picker that matches users after a brief typing pause and displays user avatars, names, and emails
      4. Event Registrants: Searchable event selector that automatically targets both registered members and public registrants of the chosen event
    - Before sending, a Live Audience Reach card displays real-time reachable counts (members, public registrants where applicable, email reach, and push subscription reach)
    - Administrators can use the "Draft with Hub AI" assistant to generate or refine notification titles and messages from a brief prompt
    - Notification payloads include a required Title, a required Message, and an optional Destination Link
    - A mandatory confirmation dialog displays the selected channels, recipient summary or role/event badges, mass-broadcast warnings when applicable, and a full message preview before dispatch
    - A companion Broadcast Analytics Dashboard tracks past broadcast delivery performance and engagement metrics
    - Automated and manual Sunday service reminders are managed separately in the companion Sunday Service Reminders console
    - Recipients see real-time unread alert badges on the header notification bell, can filter notifications by All or Unread, mark individual or all alerts as read, delete alerts, and manage web push subscriptions

  Scenario: Administrator broadcasts a multi-channel alert to all users with reach validation and confirmation gate
    Given I am signed in as an authorized administrator under Settings → Notifications
    And both Push and Email channels are enabled by default
    When I select Target Audience "All Users"
    Then the Live Audience Reach card updates to show the total reachable members along with Push and Email reach counts
    When I enter Title "Sunday Service Advisory" and Message "Service starts at 9:00 AM"
    And I click "Send Broadcast"
    Then the confirmation dialog opens showing both Push and Email channels, a mass broadcast warning, and the message preview
    When I confirm the broadcast
    Then the notification is dispatched across the selected channels
    And a success message confirms the broadcast was sent

  Scenario: Administrator broadcasts to registrants of a specific event
    Given I am on the Notification Broadcasting page under Settings → Notifications
    When I select Target Audience "Event Registrants"
    And I search for and choose an upcoming event from the event picker
    Then the Live Audience Reach card displays reachable registered members and public registrants for that event along with their email and push reach
    When I compose the message and click "Send Broadcast"
    Then the confirmation dialog displays the selected event badge and audience summary
    When I confirm the broadcast
    Then both registered members and public registrants of that event receive the notification through their available channels

  Scenario: Administrator broadcasts to dynamic administrative and volunteer roles
    Given I am on the Notification Broadcasting page
    When I select Target Audience "Specific Roles"
    And I choose an administrative role from the dynamic role list and a volunteer service role such as "Prayer Coach"
    And I disable the Push channel so only Email is selected
    And I click "Send Broadcast"
    Then the confirmation dialog shows the Email channel only and badge pills for each selected role
    When I confirm the broadcast
    Then all users holding any of the selected roles receive the email broadcast

  Scenario: Administrator uses Draft with Hub AI to compose a broadcast
    Given I am on the Notification Broadcasting page
    When I open "Draft with Hub AI" and provide a short description of the announcement I want to send
    Then the assistant generates a suggested title and message tailored for the broadcast
    When I accept the suggestion
    Then the Title and Message fields are populated so I can review or edit them before sending

  Scenario: Administrator selects a specific user and cancels at the confirmation gate
    Given I am on the Notification Broadcasting page
    When I select Target Audience "Specific User"
    And I type part of a member's name into the user picker
    Then matching users appear with their avatars, names, and emails
    When I select a user and click "Send Broadcast"
    Then the confirmation dialog displays the selected user's profile and message preview
    When I click "Back to Edit"
    Then the dialog closes without sending and all of my entered fields remain intact

  Scenario: Administrator reviews broadcast history on the Broadcast Analytics Dashboard
    Given I am an authorized administrator under Settings → Notifications
    When I open the companion Broadcast Analytics Dashboard
    Then I see delivery summaries and historical broadcast performance across Push and Email channels
    And I can navigate to the Sunday Service Reminders console for recurring service reminder outreach

  Scenario: Recipient receives and manages an in-app notification
    Given I am signed in to the application
    When an administrator sends a broadcast targeting me
    Then my header notification bell updates immediately with an unread count badge
    When I open the notification drawer
    Then I see the new alert marked as unread and can filter between "All" and "Unread"
    When I select the alert
    Then it is marked as read and navigates me to its destination link if one was provided
