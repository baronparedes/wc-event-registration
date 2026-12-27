Feature: Event Cover Photo
  As an admin
  I want to upload, adjust/crop, replace, and remove an event's cover photo
  So that the event displays attractive, consistent imagery across the Welcome Hub, Event Countdown page, and shareable cards

  Context: Business Rules
    - Cover photos are optional per event
    - Supported image formats: JPEG, PNG, and WebP
    - Maximum file size: 10MB
    - Admins can drag and drop an image or browse from their device
    - Selecting a valid image uploads it immediately and displays it in the form preview
    - Clicking the Adjust/Crop button on an existing cover photo opens the Crop/Adjust dialog (16:9 framing with zoom and crop controls)
    - Uploading a new image or saving an adjusted crop replaces and cleans up the previous cover photo
    - Cover photos appear on Welcome Hub event cards, event headers, Event Preview, the Event Countdown page, and Share Countdown image cards

  Scenario: Upload a valid cover photo immediately upon selection
    Given I am on the event form and see the "Cover Photo" section
    When I select or drop a valid JPEG, PNG, or WebP image under 10MB
    Then the image uploads immediately
    And I see a confirmation message
    And the uploaded cover photo appears in the form preview

  Scenario: Open Crop/Adjust dialog for an existing cover photo
    Given the event already has an uploaded cover photo
    When I click the Adjust/Crop button on the cover photo preview
    Then the Crop/Adjust dialog opens with the current cover photo
    And I can zoom and adjust the 16:9 crop framing
    When I save the adjusted crop
    Then the newly cropped version replaces the previous image
    And I see a confirmation message

  Scenario: Reject an unsupported file type
    Given I am on the event form
    When I attempt to upload a GIF or PDF file as the cover photo
    Then the upload is rejected
    And I see an error message explaining that only JPEG, PNG, or WebP images are supported

  Scenario: Reject an image exceeding 10MB
    Given I am on the event form
    When I attempt to upload an image larger than 10MB
    Then the upload is rejected
    And I see an error message stating the 10MB maximum file size limit

  Scenario: Remove an existing cover photo
    Given the event already has a cover photo
    When I click the remove button on the cover photo
    Then the cover photo is deleted
    And the preview returns to the empty state

  Scenario: Cover photo appears across public event surfaces
    Given a published event has a cover photo configured
    When a visitor views the Welcome Hub, the Event Countdown page, or generates a Share Countdown card
    Then the event's cover photo is displayed consistently on each surface
