import type {
  InterviewChecklistItem,
  InterviewProfileRefKey,
  InterviewRecommendation,
  InterviewTemplateConfig,
  RecruitmentApplication,
  RecruitmentInterviewSheet,
} from './types';

export const INTERVIEW_PROFILE_REF_OPTIONS: Array<{
  value: InterviewProfileRefKey | '';
  label: string;
}> = [
  { value: '', label: 'None' },
  { value: 'glc1_status', label: 'Step 1: GLC 1 Status' },
  { value: 'other_ministries', label: 'Step 1: Other CCF Ministries' },
  { value: 'dgroup_member', label: 'Step 1: DGroup Membership / Leader' },
  { value: 'dgroup_consistent', label: 'Step 1: Consistent DGroup Attendance' },
  { value: 'life_stage', label: 'Step 1: Life Stage / Civil Status' },
  { value: 'occupation', label: 'Step 1: Occupation & Company' },
  { value: 'ccf_member_since', label: 'Step 1: CCF Member Since' },
];

export const INTERVIEW_RECOMMENDATION_OPTIONS: Array<{
  value: InterviewRecommendation;
  label: string;
}> = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'needs_follow_up', label: 'Needs Follow-up' },
  { value: 'not_recommended', label: 'Not Recommended' },
];

export const DEFAULT_INTERVIEW_TEMPLATE: InterviewTemplateConfig = {
  guidance_notes: [
    'Interviewing is an important part of the Volunteer Application Process which is why interview questions are so essential and effective if you ask the right questions.',
    'It helps the Ministry get to know the applicant on a personal level so proper preparation ensures an efficient conversation and communicates that the Ministry values its volunteers.',
    'Keep in mind that this is a volunteer position so try to avoid making it feel like a job interview. The volunteer service is offered as an opportunity to serve God, other people and thereby glorify Him.',
  ],
  checklist_items: [
    {
      item_key: 'glc1_completed',
      label: 'Completed GLC 1 (Books 1 - 4)',
      profile_ref_key: 'glc1_status',
      is_active: true,
      display_order: 1,
    },
    {
      item_key: 'ccf_seminars',
      label: 'Attended Seminars conducted by CCF',
      is_active: true,
      display_order: 2,
    },
    {
      item_key: 'other_ccf_ministry',
      label: 'Involved in other CCF Ministry',
      profile_ref_key: 'other_ministries',
      is_active: true,
      display_order: 3,
    },
    {
      item_key: 'ccf_mission_vision',
      label: 'Knows and can recite CCF Mission/Vision',
      is_active: true,
      display_order: 4,
    },
    {
      item_key: 'dgroup_member_or_leader',
      label: 'Member of a DGroup or DGroup leader',
      profile_ref_key: 'dgroup_member',
      is_active: true,
      display_order: 5,
    },
    {
      item_key: 'dgroup_consistent',
      label: 'Consistent participation in DGroup meeting',
      profile_ref_key: 'dgroup_consistent',
      is_active: true,
      display_order: 6,
    },
    {
      item_key: 'wc_rules_dress_code',
      group_label: 'Willing to abide by the rules and procedures set by the WC leaders',
      label: 'a. DRESS CODE',
      is_active: true,
      display_order: 7,
    },
    {
      item_key: 'wc_rules_commitment_schedule',
      group_label: 'Willing to abide by the rules and procedures set by the WC leaders',
      label: 'b. COMMITMENT SCHEDULE (at least 4 Services)',
      help_text:
        'What is your free time on Sundays to serve here in the WC without sacrificing the time for your family?',
      is_active: true,
      display_order: 8,
    },
    {
      item_key: 'wc_rules_call_time',
      group_label: 'Willing to abide by the rules and procedures set by the WC leaders',
      label: 'c. CALL TIME (9:45am; 12:45pm; 3:45pm)',
      is_active: true,
      display_order: 9,
    },
    {
      item_key: 'wc_rules_recruitment_cooperation',
      group_label: 'Willing to abide by the rules and procedures set by the WC leaders',
      label: 'd. Cooperation to finish Recruitment Process',
      is_active: true,
      display_order: 10,
    },
  ],
  interview_questions: [
    {
      question_key: 'family_background',
      prompt: 'Describe your family (Personal Status: Single, Married, Widow, Widower, Separated?)',
      profile_ref_key: 'life_stage',
      is_active: true,
      display_order: 1,
    },
    {
      question_key: 'occupation_living',
      prompt: 'What do you do for a living?',
      profile_ref_key: 'occupation',
      is_active: true,
      display_order: 2,
    },
    {
      question_key: 'ccf_tenure',
      prompt: 'How long have you been with CCF?',
      profile_ref_key: 'ccf_member_since',
      is_active: true,
      display_order: 3,
    },
    {
      question_key: 'ministry_motivation',
      prompt:
        'How did you learn about this Ministry position? What made you decide to join this ministry?',
      is_active: true,
      display_order: 4,
    },
    {
      question_key: 'tasks_strengths_weaknesses',
      prompt: 'What are some tasks that you prefer to do? Not to do? Strengths? Weaknesses?',
      help_text: 'Ask probing questions based on the task they applied on.',
      is_active: true,
      display_order: 5,
    },
    {
      question_key: 'gospel_sharing_demo',
      prompt: 'When was the last time you shared the gospel? How did you do it?',
      help_text: 'FOR SHARERS only: Test the Applicant to share using any of these methods.',
      roles_only: ['Prayer Coach'],
      methods_options: [
        'Best Decision Tract',
        "God's Way to Heaven",
        '4 Spiritual Truths',
        'One-Verse Sharing',
        'Wordless Booklet',
        'Personal Testimony',
      ],
      is_active: true,
      display_order: 6,
    },
    {
      question_key: 'case_scenario_maturity',
      prompt: 'Give a case scenario to test the spiritual maturity of the applicant.',
      is_active: true,
      display_order: 7,
    },
    {
      question_key: 'applicant_questions',
      prompt: 'Do you have any other questions for me?',
      is_active: true,
      display_order: 8,
    },
  ],
  ending_note:
    'Thank the volunteer and show appreciation for the time and talent that he/she is offering to help us in our WC Ministry. You may also pray for the approval of the application.',
};

export function resolveInterviewTemplate(
  template?: InterviewTemplateConfig | null,
): InterviewTemplateConfig {
  if (
    !template ||
    !Array.isArray(template.checklist_items) ||
    template.checklist_items.length === 0 ||
    !Array.isArray(template.interview_questions) ||
    template.interview_questions.length === 0
  ) {
    return DEFAULT_INTERVIEW_TEMPLATE;
  }
  return template;
}

export function resolveInterviewProfileReference(
  application: RecruitmentApplication,
  refKey?: InterviewProfileRefKey | null,
): string | null {
  if (!refKey) return null;

  switch (refKey) {
    case 'glc1_status': {
      const glc1 = application.spiritual_background?.glc1_status;
      const glc2 = application.spiritual_background?.glc2_status;
      if (!glc1) return null;
      return glc2 && glc2 !== 'None' ? `GLC 1: ${glc1} · GLC 2: ${glc2}` : `GLC 1: ${glc1}`;
    }
    case 'other_ministries': {
      const other = application.spiritual_background?.other_ministries?.trim();
      return other ? `Other Ministries: ${other}` : 'Other Ministries: None listed';
    }
    case 'dgroup_member': {
      const dg = application.dgroup_info;
      if (!dg) return null;
      const roleLabel = dg.is_dgroup_leader
        ? `DGroup Leader${dg.leader_since ? ` (since ${dg.leader_since})` : ''}`
        : `DGroup Member${dg.member_since ? ` (since ${dg.member_since})` : ''}`;
      return dg.leader_name ? `${roleLabel} · Leader: ${dg.leader_name}` : roleLabel;
    }
    case 'dgroup_consistent': {
      const dg = application.dgroup_info;
      if (!dg) return null;
      return dg.is_constant_attendee
        ? 'Reported consistent DGroup attendance'
        : 'Reported inconsistent DGroup attendance';
    }
    case 'life_stage': {
      const stage = application.life_stage?.trim();
      const anniv = application.personal_details?.wedding_anniversary?.trim();
      if (!stage) return null;
      return anniv ? `Life Stage: ${stage} · Anniversary: ${anniv}` : `Life Stage: ${stage}`;
    }
    case 'occupation': {
      const occ = application.personal_details?.occupation?.trim();
      const company = application.personal_details?.company_name?.trim();
      if (!occ) return null;
      return company ? `${occ} at ${company}` : occ;
    }
    case 'ccf_member_since': {
      const since = application.spiritual_background?.ccf_member_since?.trim();
      return since ? `CCF Member Since: ${since}` : null;
    }
    default:
      return null;
  }
}

export function getInterviewChecklistSummary(
  sheet: RecruitmentInterviewSheet | null | undefined,
  checklistItems: InterviewChecklistItem[],
): { yesCount: number; noCount: number; answeredCount: number; totalCount: number } {
  const activeItems = checklistItems.filter((item) => item.is_active);
  let yesCount = 0;
  let noCount = 0;

  if (sheet?.checklist_responses) {
    for (const item of activeItems) {
      const answer = sheet.checklist_responses[item.item_key]?.answer;
      if (answer === 'yes') yesCount += 1;
      else if (answer === 'no') noCount += 1;
    }
  }

  return {
    yesCount,
    noCount,
    answeredCount: yesCount + noCount,
    totalCount: activeItems.length,
  };
}
