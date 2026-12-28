begin;

-- Seed default WC Volunteer Interview template into app_settings ('recruitment')
update public.app_settings
set
  value = jsonb_set(
    value,
    '{interview_template}',
    $json${
      "guidance_notes": [
        "Interviewing is an important part of the Volunteer Application Process which is why interview questions are so essential and effective if you ask the right questions.",
        "It helps the Ministry get to know the applicant on a personal level so proper preparation ensures an efficient conversation and communicates that the Ministry values its volunteers.",
        "Keep in mind that this is a volunteer position so try to avoid making it feel like a job interview. The volunteer service is offered as an opportunity to serve God, other people and thereby glorify Him."
      ],
      "checklist_items": [
        {
          "item_key": "glc1_completed",
          "label": "Completed GLC 1 (Books 1 - 4)",
          "profile_ref_key": "glc1_status",
          "is_active": true,
          "display_order": 1
        },
        {
          "item_key": "ccf_seminars",
          "label": "Attended Seminars conducted by CCF",
          "is_active": true,
          "display_order": 2
        },
        {
          "item_key": "other_ccf_ministry",
          "label": "Involved in other CCF Ministry",
          "profile_ref_key": "other_ministries",
          "is_active": true,
          "display_order": 3
        },
        {
          "item_key": "ccf_mission_vision",
          "label": "Knows and can recite CCF Mission/Vision",
          "is_active": true,
          "display_order": 4
        },
        {
          "item_key": "dgroup_member_or_leader",
          "label": "Member of a DGroup or DGroup leader",
          "profile_ref_key": "dgroup_member",
          "is_active": true,
          "display_order": 5
        },
        {
          "item_key": "dgroup_consistent",
          "label": "Consistent participation in DGroup meeting",
          "profile_ref_key": "dgroup_consistent",
          "is_active": true,
          "display_order": 6
        },
        {
          "item_key": "wc_rules_dress_code",
          "group_label": "Willing to abide by the rules and procedures set by the WC leaders",
          "label": "a. DRESS CODE",
          "is_active": true,
          "display_order": 7
        },
        {
          "item_key": "wc_rules_commitment_schedule",
          "group_label": "Willing to abide by the rules and procedures set by the WC leaders",
          "label": "b. COMMITMENT SCHEDULE (at least 4 Services)",
          "help_text": "What is your free time on Sundays to serve here in the WC without sacrificing the time for your family?",
          "is_active": true,
          "display_order": 8
        },
        {
          "item_key": "wc_rules_call_time",
          "group_label": "Willing to abide by the rules and procedures set by the WC leaders",
          "label": "c. CALL TIME (9:45am; 12:45pm; 3:45pm)",
          "is_active": true,
          "display_order": 9
        },
        {
          "item_key": "wc_rules_recruitment_cooperation",
          "group_label": "Willing to abide by the rules and procedures set by the WC leaders",
          "label": "d. Cooperation to finish Recruitment Process",
          "is_active": true,
          "display_order": 10
        }
      ],
      "interview_questions": [
        {
          "question_key": "family_background",
          "prompt": "Describe your family (Personal Status: Single, Married, Widow, Widower, Separated?)",
          "profile_ref_key": "life_stage",
          "is_active": true,
          "display_order": 1
        },
        {
          "question_key": "occupation_living",
          "prompt": "What do you do for a living?",
          "profile_ref_key": "occupation",
          "is_active": true,
          "display_order": 2
        },
        {
          "question_key": "ccf_tenure",
          "prompt": "How long have you been with CCF?",
          "profile_ref_key": "ccf_member_since",
          "is_active": true,
          "display_order": 3
        },
        {
          "question_key": "ministry_motivation",
          "prompt": "How did you learn about this Ministry position? What made you decide to join this ministry?",
          "is_active": true,
          "display_order": 4
        },
        {
          "question_key": "tasks_strengths_weaknesses",
          "prompt": "What are some tasks that you prefer to do? Not to do? Strengths? Weaknesses?",
          "help_text": "Ask probing questions based on the task they applied on.",
          "is_active": true,
          "display_order": 5
        },
        {
          "question_key": "gospel_sharing_demo",
          "prompt": "When was the last time you shared the gospel? How did you do it?",
          "help_text": "FOR SHARERS only: Test the Applicant to share using any of these methods.",
          "roles_only": ["Prayer Coach"],
          "methods_options": [
            "Best Decision Tract",
            "God's Way to Heaven",
            "4 Spiritual Truths",
            "One-Verse Sharing",
            "Wordless Booklet",
            "Personal Testimony"
          ],
          "is_active": true,
          "display_order": 6
        },
        {
          "question_key": "case_scenario_maturity",
          "prompt": "Give a case scenario to test the spiritual maturity of the applicant.",
          "is_active": true,
          "display_order": 7
        },
        {
          "question_key": "applicant_questions",
          "prompt": "Do you have any other questions for me?",
          "is_active": true,
          "display_order": 8
        }
      ],
      "ending_note": "Thank the volunteer and show appreciation for the time and talent that he/she is offering to help us in our WC Ministry. You may also pray for the approval of the application."
    }$json$::jsonb,
    true
  )
where
  key = 'recruitment'
  and not (value ? 'interview_template');

commit;
