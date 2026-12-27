Feature: Admin Hub AI Chat Assistant
  As a hub administrator
  I want to interact with Hub AI in the admin panel
  So that I can ask operational questions, reference specific members safely, and draft new events or forms quickly

  Context: Business Rules
    - The assistant is presented under the "Hub AI" header with a "Beta" badge and a disclaimer that AI responses may be inaccurate
    - Empty conversations display suggested helper prompts so administrators can get started quickly
    - Administrators can type "@" to search and mention specific members with autocomplete; member lookups protect privacy by omitting sensitive personal contact details when querying the assistant
    - Responses stream in real time, and administrators can stop an in-progress response at any time using the Stop button
    - Each assistant response includes a Copy button to copy the message text to the clipboard
    - Hub AI supports operational queries as well as two-phase AI draft creation for new events and forms (proposing a structured draft preview for review before saving)
    - Conversation history is preserved locally within the current browser tab session, using a sliding window of the last 10 messages for context
    - Administrators can manually clear the conversation at any time
    - Network errors, rate limits, or quota exhaustion are handled gracefully with a friendly fallback message

  Scenario: View the Hub AI chat interface and suggested prompts
    Given I am an authenticated hub administrator
    When I visit the admin chat page
    Then I see the "Hub AI" header with a "Beta" badge
    And I see a notice reminding me that AI responses can be inaccurate
    And when no messages exist yet, I see suggested helper prompts I can click to start a conversation

  Scenario: Send an operational query and copy the response
    Given I am an authenticated hub administrator on the Hub AI chat page
    When I click a suggested helper prompt or enter a question and submit
    Then my message appears in the conversation
    And Hub AI streams its response in real time while scrolling the chat view to the bottom
    When the response finishes
    And I click the Copy button on the assistant message
    Then the response content is copied to my clipboard

  Scenario: Stop an in-progress streaming response
    Given I have submitted a message and Hub AI is currently streaming a response
    When I click the Stop button
    Then streaming immediately stops and preserves the partial response received so far
    And I can immediately send a new message

  Scenario: Mention a member with privacy-protected autocomplete
    Given I am composing a message in Hub AI
    When I type "@" followed by part of a member's name
    Then an autocomplete menu lists matching members
    When I select a member and submit my question
    Then Hub AI answers using the referenced member's operational context without exposing sensitive personal contact details

  Scenario: Create an event or form draft through two-phase AI drafting
    Given I am on the Hub AI chat page
    When I ask Hub AI to draft a new event or dynamic form
    Then in the first phase Hub AI presents a structured draft proposal showing the suggested title, settings, and fields
    And no record is saved until I review and confirm creation
    When I confirm the proposed draft
    Then in the second phase the system creates the draft event or form and provides a link to open it

  Scenario: Clear chat history and preserve session history
    Given I have an active conversation with Hub AI
    When I leave and return to the chat page within the same browser session
    Then my previous messages are restored so I can continue the conversation
    When I click the "Clear Chat" button
    Then all messages are removed from the conversation and the local session history is cleared

  Scenario: Handle rate limits or quota exhaustion gracefully
    Given I am on the Hub AI chat page
    When I submit a message while the AI service is rate-limited or out of quota
    Then the assistant displays a fallback message saying "I'm on a coffee break, you can come back later."
    And I can continue trying again later without losing the chat interface
