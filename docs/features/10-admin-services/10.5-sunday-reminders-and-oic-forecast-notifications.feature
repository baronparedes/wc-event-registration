Feature: Sunday Service Reminders and OIC Forecast Notifications
  As an administrator
  I want to manage Sunday service reminders for volunteers and dispatch upcoming Sunday schedule and forecast notifications to OICs
  So that volunteers remember their commitments and Officers-in-Charge have timely visibility into expected staffing and watchlists

  Context: Business Rules
    - The Sunday Service Reminders console previews the upcoming target Sunday and the scheduled volunteers eligible to receive reminders
    - Delivery status logs track whether Push and Email reminders were sent, skipped, or failed for each volunteer
    - Admins can manually trigger Push and/or Email reminder dispatches for the target Sunday
    - If reminders have already been dispatched for the target Sunday, manual re-sending requires explicit force-resend confirmation to prevent accidental duplicate alerts
    - OIC Upcoming Sunday Schedule & Forecast Notifications run automatically on schedule and can also be triggered manually by authorized admins
    - OIC forecast notifications present a grouped and sorted staffing watchlist organized by service slot and role
    - Forecast watchlists use neutral volunteer reliability tier labels (Regular, Occasional, Infrequent) accompanied by a clear color legend and never expose raw internal numerical scores

  Scenario: Preview upcoming Sunday reminders and inspect delivery logs
    Given I am logged in as an administrator on the Sunday Service Reminders console
    When the page loads
    Then I see the upcoming target Sunday date and a preview of scheduled volunteers
    And I see delivery status logs showing Push and Email reminder outcomes

  Scenario: Manually dispatch Sunday reminders via Push and Email
    Given I am on the Sunday Service Reminders console for an upcoming Sunday where reminders have not yet been sent
    When I select Push and Email delivery channels and click to send reminders
    Then reminders are dispatched to eligible scheduled volunteers
    And the delivery status logs update to reflect the sent notifications

  Scenario: Force-resend confirmation prevents accidental duplicate reminders
    Given reminders have already been sent for the target Sunday
    When I attempt to manually dispatch reminders again
    Then the system displays a force-resend confirmation prompt warning that reminders were already sent
    And reminders are only re-dispatched if I explicitly confirm the force-resend

  Scenario: Automated and manual OIC Upcoming Sunday Schedule & Forecast Notifications
    Given an upcoming Sunday has scheduled volunteers and staffing targets
    When the scheduled OIC forecast notification runs automatically or an admin triggers it manually
    Then designated OIC recipients receive the upcoming Sunday schedule and forecast notification
    And the staffing watchlist is grouped and sorted clearly by time slot and role
    And each volunteer is labeled using the neutral reliability tiers (Regular, Occasional, Infrequent) with a matching color legend
