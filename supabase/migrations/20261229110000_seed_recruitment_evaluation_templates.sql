begin;

-- Seed default per-role WC Volunteer Evaluation templates into app_settings ('recruitment')
-- Starts with Prayer Coach; other roles can be added cleanly under evaluation_templates.<Role>
update public.app_settings
set
  value = jsonb_set(
    value,
    '{evaluation_templates}',
    $json${
      "Prayer Coach": {
        "title": "Evaluation Report for Prayer Coach",
        "guidance_notes": [
          "Please fill out the needed information accurately and completely.",
          "This aims to assess if the prayer coach (PC) is equipped and knowledgeable of Welcome Center policies and procedures. Kindly evaluate objectively and identify the strengths and weaknesses of the PC if it is aligned with our mission and vision."
        ],
        "metadata_fields": [
          {
            "field_key": "number_of_visitors",
            "label": "Number of Visitors",
            "field_type": "number",
            "placeholder": "e.g., 2",
            "is_required": false,
            "is_active": true,
            "display_order": 1
          }
        ],
        "rating_scale": [
          {
            "value": 4,
            "label": "Excellent",
            "description": "Applicant fully demonstrates all aspects of the criterion and shows no mistakes"
          },
          {
            "value": 3,
            "label": "Highly Satisfactory",
            "description": "Applicant fully demonstrates all aspects of the criterion and shows few minor mistakes"
          },
          {
            "value": 2,
            "label": "Satisfactory",
            "description": "Applicant demonstrates some aspects of the criterion and shows significant mistakes"
          },
          {
            "value": 1,
            "label": "Unsatisfactory",
            "description": "Applicant does not address important aspects of criterion and presented wrong information"
          }
        ],
        "recommendation_bands": [
          {
            "code": "passed",
            "short_code": "P",
            "label": "PASSED (P)",
            "min_score": 3.0,
            "max_score": 4.0
          },
          {
            "code": "re_evaluate",
            "short_code": "RE",
            "label": "RE-Evaluate (RE)",
            "min_score": 2.5,
            "max_score": 2.99
          },
          {
            "code": "re_train",
            "short_code": "RT",
            "label": "RE-Train (RT)",
            "min_score": 2.0,
            "max_score": 2.49
          },
          {
            "code": "trial_assignment",
            "short_code": "TA",
            "label": "Trial Assignment (TA)",
            "min_score": 1.0,
            "max_score": 1.99
          }
        ],
        "sections": [
          {
            "section_key": "greeting",
            "roman_numeral": "I",
            "title": "GREETING",
            "allow_na": false,
            "is_active": true,
            "display_order": 1,
            "items": [
              {
                "item_key": "greeting_1",
                "label": "Welcomes the visitor(s) warmly and with a smile",
                "is_active": true,
                "display_order": 1
              },
              {
                "item_key": "greeting_2",
                "label": "Introduces himself and asks politely the name of the guest(s)",
                "is_active": true,
                "display_order": 2
              },
              {
                "item_key": "greeting_3",
                "label": "Offers snacks cheerfully",
                "is_active": true,
                "display_order": 3
              },
              {
                "item_key": "greeting_4",
                "label": "Requests the guest to accomplish the information slip and explains briefly that he can write only information he is willing to share",
                "is_active": true,
                "display_order": 4
              },
              {
                "item_key": "greeting_5",
                "label": "Volunteer fills up the small form and gives it to the ushers",
                "is_active": true,
                "display_order": 5
              }
            ]
          },
          {
            "section_key": "icebreaker_small_talk_feedback",
            "roman_numeral": "II",
            "title": "ICEBREAKER / SMALL TALK / FEEDBACK",
            "allow_na": false,
            "is_active": true,
            "display_order": 2,
            "items": [
              {
                "item_key": "icebreaker_1",
                "label": "The sharer opens up a positive and meaningful conversation",
                "is_active": true,
                "display_order": 1
              },
              {
                "item_key": "icebreaker_2",
                "label": "A polite question is raised by the PC that makes the visitor feels comfortable and relaxed",
                "is_active": true,
                "display_order": 2
              },
              {
                "item_key": "icebreaker_3",
                "label": "Asks encouragingly feedback regarding his/her experience at CCF",
                "is_active": true,
                "display_order": 3
              },
              {
                "item_key": "icebreaker_4",
                "label": "Shares the mission, vision, and small group activities of CCF",
                "is_active": true,
                "display_order": 4
              }
            ]
          },
          {
            "section_key": "gospel_sharing",
            "roman_numeral": "III",
            "title": "GOSPEL SHARING",
            "allow_na": true,
            "is_active": true,
            "display_order": 3,
            "items": [
              {
                "item_key": "gospel_1",
                "label": "Ask the guest's permission before sharing the gospel and stick with it",
                "is_active": true,
                "display_order": 1
              },
              {
                "item_key": "gospel_2",
                "label": "Uses suitable material in gospel sharing based on the allotted time given by the guest (One Verse or Bookmark or Best Decision)",
                "is_active": true,
                "display_order": 2
              },
              {
                "item_key": "gospel_3",
                "label": "The gospel is presented with clarity and organized manner",
                "is_active": true,
                "display_order": 3
              },
              {
                "item_key": "gospel_4",
                "label": "The PC explains and leads the guest to the prayer of acceptance",
                "is_active": true,
                "display_order": 4
              },
              {
                "item_key": "gospel_5",
                "label": "Ends the sharing session by praying for the guest",
                "is_active": true,
                "display_order": 5
              },
              {
                "item_key": "gospel_6",
                "label": "Fills out the reverse side of Guest Information Sheet and gives the completed form to Backroom Support",
                "is_active": true,
                "display_order": 6
              }
            ]
          },
          {
            "section_key": "giveaways_closing",
            "roman_numeral": "IV",
            "title": "GIVEAWAYS / CLOSING",
            "allow_na": false,
            "is_active": true,
            "display_order": 4,
            "items": [
              {
                "item_key": "closing_1",
                "label": "Gives the gift and reads the welcome letter enthusiastically",
                "is_active": true,
                "display_order": 1
              },
              {
                "item_key": "closing_2",
                "label": "Encourages the guest to come back and get the bible in his next visit",
                "is_active": true,
                "display_order": 2
              },
              {
                "item_key": "closing_3",
                "label": "Ends the guest's experience at the WC fruitfully and in reasonable time",
                "is_active": true,
                "display_order": 3
              },
              {
                "item_key": "closing_4",
                "label": "Ushers the guest to the door and gives the reading materials",
                "is_active": true,
                "display_order": 4
              },
              {
                "item_key": "closing_5",
                "label": "Uses the prescribed script in Welcoming the guest",
                "is_active": true,
                "display_order": 5
              }
            ]
          }
        ]
      }
    }$json$::jsonb,
    true
  ),
  updated_at = now()
where
  key = 'recruitment'
  and not (value ? 'evaluation_templates');

commit;
