Feature: Inactive Member Reactivation
  As a Recruitment Manager or Administrator
  I want to reactivate deactivated Welcome Center members according to their duration of inactivity
  So that returning volunteers complete the appropriate re-onboarding path while preserving accountability and historical records

  Context: Business Rules
    - Configurable Inactivity Thresholds:
      - Recruitment Managers can configure two inactivity thresholds in Recruitment Settings:
        - Orientation-only reactivation threshold (default: 13 Sundays of inactivity).
        - Full recruitment reactivation threshold (default: 26 Sundays of inactivity).
    - Automated Path Recommendation:
      - Opening the Reactivate Member dialog for a deactivated member computes their inactivity duration in Sundays and displays the recommended reactivation path:
        1. Direct Restoration (under the orientation threshold, e.g., fewer than 13 Sundays): Restores the member immediately to active status without entering the recruitment pipeline.
        2. Orientation-Only Reactivation (at or above the orientation threshold and below the full threshold, e.g., 13 to 25 Sundays): Creates a reactivation application badged "Reactivation · Orientation" starting directly at Step 3 (Orientation), automatically skipping Steps 1–2, 4–8, and DGroup Leader endorsement. Upon completing Step 3, the application jumps straight to Step 9 (Deployment), where deployment preserves the member's existing RFID, CCF VMT registration, profile photo, and Sunday service commitments.
        3. Full Recruitment Reactivation (at or above the full threshold, e.g., 26 or more Sundays): Redirects to the walk-in recruitment application form with a "Member Reactivation Application" banner, pre-filling the returning member's personal, work, DGroup, and photo details so they complete the full 9-step recruitment pipeline badged "Reactivation · Full".
    - Audited Admin Bypass:
      - Administrators can override a recommended orientation-only or full recruitment reactivation path to restore the member directly.
      - Performing an Admin Bypass strictly requires entering a written reason of at least 3 characters.
      - Completing a bypass automatically records a timestamped note on the member's profile and writes an immutable entry to the administrative audit log.

  Scenario: Recruitment Manager configures inactivity thresholds in Recruitment Settings
    Given I am signed in as a Recruitment Manager
    When I open "Recruitment Settings" from the Recruitment Pipeline Actions menu
    Then I see the configurable inactivity thresholds defaulting to 13 Sundays for Orientation-only reactivation and 26 Sundays for Full Recruitment reactivation
    When I update the thresholds and save
    Then future member reactivations evaluate inactivity durations against the updated thresholds

  Scenario: Administrator directly restores a member under the orientation threshold
    Given a deactivated member has been inactive for fewer than 13 Sundays
    And I am signed in as an Administrator
    When I open the Reactivate Member dialog for that member
    Then the dialog displays the computed inactivity duration and recommends "Direct Restoration"
    When I confirm direct restoration
    Then the member is immediately restored to active status without creating a recruitment application

  Scenario: Administrator initiates orientation-only reactivation for a moderately inactive member
    Given a deactivated member has been inactive for 18 Sundays (between the 13-Sunday and 26-Sunday thresholds)
    And I am signed in as an Administrator
    When I open the Reactivate Member dialog for that member
    Then the dialog displays the computed inactivity duration and recommends "Orientation-Only Reactivation"
    When I confirm starting the orientation-only reactivation
    Then a recruitment application badged "Reactivation · Orientation" is created starting at Step 3 (Orientation)
    And Steps 1–2, 4–8, and DGroup Leader endorsement are skipped
    And when Step 3 (Orientation) is completed, the application advances straight to Step 9 (Deployment)

  Scenario: Administrator initiates full recruitment reactivation for a long-inactive member
    Given a deactivated member has been inactive for 30 Sundays (at or above the 26-Sunday threshold)
    And I am signed in as an Administrator
    When I open the Reactivate Member dialog for that member
    Then the dialog displays the computed inactivity duration and recommends "Full Recruitment Reactivation"
    When I proceed with full recruitment reactivation
    Then I am directed to the walk-in recruitment application form displaying a "Member Reactivation Application" banner
    And the member's existing personal, work, DGroup, and profile photo details are pre-filled

  Scenario: Administrator performs an audited bypass to restore an inactive member directly
    Given a deactivated member's inactivity duration recommends Orientation-Only or Full Recruitment reactivation
    And I am signed in as an Administrator
    When I choose the "Admin Bypass" option in the Reactivate Member dialog
    And I enter a written justification such as "Returned from short-term medical leave approved by ministry head"
    And I confirm the bypass restoration
    Then the member is restored directly to active status
    And an automated member note recording the bypass reason is added to the member's profile
    And an audit trail entry is recorded for the bypass action

  Scenario: Admin Bypass is rejected without a valid written reason
    Given I have selected the "Admin Bypass" option in the Reactivate Member dialog
    When I leave the reason blank or enter fewer than 3 characters
    Then the confirmation button remains disabled or displays a validation error requiring a written reason of at least 3 characters
    And the member is not reactivated
