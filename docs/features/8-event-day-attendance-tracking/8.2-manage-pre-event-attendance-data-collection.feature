Feature: Manage Pre-Event Attendance Data Collection
  As an admin
  I want to configure dynamic attendance fields and organize, filter, group, and update attendee details before event day
  So that check-in staff have complete operational context (such as table assignments, team colors, and contact numbers) at the door

  Context: Business Rules
    - Attendance data collection is separate from registration answers and is available only when attendance tracking is enabled
    - Admins can define custom attendance fields using 15 supported field types: Text, Textarea, Number, Email, Phone, Select, Radio, Multi-Select, Multi-Select Toggle, Checkbox, Boolean, Date, Date & Time, Color Picker, and Rating
    - Attendance fields support conditional visibility rules so dependent fields show or hide based on another field's answer
    - Field configuration includes label, type, required/optional setting, help text, options (when applicable), conditional visibility, and display order
    - Attendance data is collected per active attendee (both registered members and public self-registered guests); cancelled registrations are excluded from the Attendee Details workspace
    - The Attendee Details modal displays the attendee's identity along with their Contact Number (phone) in the header so staff can easily reach them
    - The Manage Attendee Details workspace supports:
      - Saved Views to store and recall custom filter, grouping, and column configurations
      - Multi-level grouping across member fields, registration answers, and attendance fields
      - Advanced filters across core attendee fields (including Contact Number), registration answers, and attendance fields
      - Column picker to show, hide, and organize visible columns
      - Responsive Table, Card, and Mobile views
    - Changes to attendee attendance data are immediately visible during event-day check-in

  Scenario: Create custom attendance fields with conditional visibility
    Given attendance tracking is enabled for an event
    When I add a Select field "Assigned Area" with options "Main Hall" and "Overflow"
    And I add a Text field "Table Number" configured with a conditional visibility rule to show only when "Assigned Area" equals "Main Hall"
    And I save the fields
    Then both fields appear in the attendance field list
    And "Table Number" only appears when "Main Hall" is selected for an attendee

  Scenario: Reorder, update, and delete attendance fields
    Given multiple attendance fields are configured for an event
    When I reorder the fields and save
    Then attendee data entry and check-in screens reflect the new display order
    When I update a field's label or required flag
    Then existing saved answers are preserved
    When I delete an attendance field and confirm
    Then the field is removed from future data entry

  Scenario: Inspect and update attendee details with Contact Number in modal
    Given attendance tracking is enabled and custom attendance fields exist
    And both registered members and public self-registered guests exist for the event
    When I open the Attendee Details modal for a registered member or public guest
    Then I see the attendee's name and "Contact Number" displayed in the modal header
    And I can fill in or update their attendance field answers and save
    And the updated answers appear immediately during event-day check-in

  Scenario: Organize attendees using Saved Views, multi-level grouping, advanced filters, and column picker
    Given I am on the Manage Attendee Details page
    When I apply advanced filters (such as by role, Contact Number, or an attendance field value)
    And I configure multi-level grouping (for example, grouped by Assigned Area and then by Role)
    And I use the column picker to choose which columns to display
    And I save this configuration as a Saved View
    Then I can switch back to this Saved View later to restore the exact filters, groupings, and columns

  Scenario: Switch between Table, Card, and Mobile views
    Given I am viewing the Manage Attendee Details workspace on desktop
    When I switch between Table view and Card view
    Then attendee records render cleanly in the selected layout with all configured columns and details
    When I open the workspace on a mobile viewport
    Then the layout adapts to Mobile view for comfortable touch interaction

  Scenario: Cancelled attendees are excluded from Attendee Details
    Given a registered member or public guest has a Cancelled registration
    When I open the Manage Attendee Details workspace
    Then the cancelled attendee does not appear in the active list

  Scenario: Prevent attendance field and data management when attendance tracking is disabled
    Given attendance tracking is disabled for an event
    When I open attendance field configuration or Manage Attendee Details
    Then editing actions are unavailable
    And I see guidance to enable attendance tracking first
