begin;

-- Seed Guest Service Evaluation Report templates for Usher and Backroom Support
-- Position-driven conditional sections ensure only Attitude + selected Task subsections are rated and averaged.
update public.app_settings
set
  value = jsonb_set(
    coalesce(
      case
        when jsonb_typeof(value -> 'evaluation_templates') = 'object' then value
        else jsonb_set(
          value,
          '{evaluation_templates}',
          '{}'::jsonb,
          true
        )
      end,
      value
    ),
    '{evaluation_templates,Usher}',
    $json${
      "title": "Guest Service Evaluation Report",
      "guidance_notes": [
        "This aims to assess if servant worker (SW) is equipped and knowledgeable of Welcome Center policies and procedures. May we objectively evaluate and help identify the strengths and weaknesses of the SW if it is aligned with our mission and vision."
      ],
      "metadata_fields": [
        {
          "field_key": "evaluated_positions",
          "label": "Position Evaluated",
          "field_type": "multi_select",
          "options": [
            "Usher (Guest Assistant)",
            "GIF (Guest Info Form) Collector",
            "Encoder",
            "GLC Redemption"
          ],
          "default_values": ["Usher (Guest Assistant)"],
          "is_required": true,
          "is_active": true,
          "display_order": 1
        },
        {
          "field_key": "pc_names_verified",
          "label": "10 PCs & Life Stages Listed / Verified (Manual)",
          "field_type": "checkbox",
          "is_required": false,
          "is_active": true,
          "display_order": 2
        },
        {
          "field_key": "pc_names_notes",
          "label": "10 PCs & Life Stages Notes (Optional)",
          "field_type": "textarea",
          "placeholder": "Optional: record count or list PC names & life stages verified with the applicant",
          "is_required": false,
          "is_active": true,
          "display_order": 3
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
          "code": "fail",
          "short_code": "F",
          "label": "FAIL (F)",
          "min_score": 1.0,
          "max_score": 1.99
        }
      ],
      "sections": [
        {
          "section_key": "attitude",
          "roman_numeral": "II",
          "title": "ATTITUDE",
          "allow_na": false,
          "is_active": true,
          "display_order": 1,
          "items": [
            {
              "item_key": "attitude_1",
              "label": "Serves with warm heart and a smile",
              "is_active": true,
              "display_order": 1
            },
            {
              "item_key": "attitude_2",
              "label": "Greets the Guests and Volunteers encountered",
              "is_active": true,
              "display_order": 2
            },
            {
              "item_key": "attitude_3",
              "label": "Shows interest in the task assigned",
              "is_active": true,
              "display_order": 3
            },
            {
              "item_key": "attitude_4",
              "label": "Punctuality on duty",
              "is_active": true,
              "display_order": 4
            },
            {
              "item_key": "attitude_5",
              "label": "Gives positive feedback for improvement",
              "is_active": true,
              "display_order": 5
            }
          ]
        },
        {
          "section_key": "task_usher",
          "roman_numeral": "III-A",
          "title": "TASK: USHER (GUEST ASSISTANT)",
          "allow_na": false,
          "is_active": true,
          "display_order": 2,
          "visible_when_metadata": {
            "field_key": "evaluated_positions",
            "includes_any": ["Usher (Guest Assistant)"]
          },
          "items": [
            {
              "item_key": "usher_1",
              "label": "Welcomes and entertains Guests with enthusiasm",
              "is_active": true,
              "display_order": 1
            },
            {
              "item_key": "usher_2",
              "label": "Exerts efforts to know the names and background of the PC",
              "is_active": true,
              "display_order": 2
            },
            {
              "item_key": "usher_3",
              "label": "Knows whom to assign the Guests based on their Life Stage",
              "is_active": true,
              "display_order": 3
            },
            {
              "item_key": "usher_4",
              "label": "Ensures that the Entrances are properly manned before leaving the post",
              "is_active": true,
              "display_order": 4
            },
            {
              "item_key": "usher_5",
              "label": "Wears the proper dress code and is presentable",
              "is_active": true,
              "display_order": 5
            }
          ]
        },
        {
          "section_key": "task_gif_collector",
          "roman_numeral": "III-B",
          "title": "TASK: GUEST INFO FORM COLLECTOR",
          "allow_na": false,
          "is_active": true,
          "display_order": 3,
          "visible_when_metadata": {
            "field_key": "evaluated_positions",
            "includes_any": ["GIF (Guest Info Form) Collector"]
          },
          "items": [
            {
              "item_key": "gif_1",
              "label": "Patiently waits for the PCs to submit their Guests GIF",
              "is_active": true,
              "display_order": 1
            },
            {
              "item_key": "gif_2",
              "label": "Collect the filled out \"Information Slip\" form at the cue of the Sharer",
              "is_active": true,
              "display_order": 2
            },
            {
              "item_key": "gif_3",
              "label": "Checks accuracy, completeness and signature of the guests and PC",
              "is_active": true,
              "display_order": 3
            },
            {
              "item_key": "gif_4",
              "label": "Ensures that the penmanship and info written on the form is visible",
              "is_active": true,
              "display_order": 4
            },
            {
              "item_key": "gif_5",
              "label": "Give the Guest Info Form immediately to the Bible Issuer",
              "is_active": true,
              "display_order": 5
            },
            {
              "item_key": "gif_6",
              "label": "Randomly check the completeness of the Bible Kit with the Gospel Tract inserted.",
              "is_active": true,
              "display_order": 6
            },
            {
              "item_key": "gif_7",
              "label": "Turns over the correct number of Bible Kits to the right PC or Table",
              "is_active": true,
              "display_order": 7
            }
          ]
        },
        {
          "section_key": "task_encoder",
          "roman_numeral": "III-C",
          "title": "TASK: ENCODER",
          "allow_na": false,
          "is_active": true,
          "display_order": 4,
          "visible_when_metadata": {
            "field_key": "evaluated_positions",
            "includes_any": ["Encoder"]
          },
          "items": [
            {
              "item_key": "encoder_1",
              "label": "Obtains the GIF documents from the Bible Kit Issuer by batch",
              "is_active": true,
              "display_order": 1
            },
            {
              "item_key": "encoder_2",
              "label": "Correctly and accurately encodes GIF data to the Google Sheet",
              "is_active": true,
              "display_order": 2
            },
            {
              "item_key": "encoder_3",
              "label": "Politely asks questions for any unreadable or unclear information",
              "is_active": true,
              "display_order": 3
            },
            {
              "item_key": "encoder_4",
              "label": "Knows how to say thank you and is always grateful",
              "is_active": true,
              "display_order": 4
            },
            {
              "item_key": "encoder_5",
              "label": "Learns and picks up very fast with minimal instruction",
              "is_active": true,
              "display_order": 5
            }
          ]
        }
      ]
    }$json$::jsonb,
    true
  ),
  updated_at = now()
where
  key = 'recruitment'
  and not (
    coalesce(value -> 'evaluation_templates', '{}'::jsonb) ? 'Usher'
  );

update public.app_settings
set
  value = jsonb_set(
    value,
    '{evaluation_templates,Backroom Support}',
    jsonb_set(
      value -> 'evaluation_templates' -> 'Usher',
      '{metadata_fields,0,default_values}',
      '[]'::jsonb,
      true
    ),
    true
  ),
  updated_at = now()
where
  key = 'recruitment'
  and (
    coalesce(value -> 'evaluation_templates', '{}'::jsonb) ? 'Usher'
  )
  and not (
    coalesce(value -> 'evaluation_templates', '{}'::jsonb) ? 'Backroom Support'
  );

commit;
