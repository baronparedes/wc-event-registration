import type {
  EvaluationCriterionRatingValue,
  EvaluationMetadataValue,
  EvaluationRatingScaleItem,
  EvaluationRecommendation,
  EvaluationRecommendationBand,
  EvaluationSectionConfig,
  EvaluationTemplateConfig,
  EvaluationTemplatesMap,
} from './types';

export const DEFAULT_EVALUATION_RATING_SCALE: EvaluationRatingScaleItem[] = [
  {
    value: 4,
    label: 'Excellent',
    description: 'Applicant fully demonstrates all aspects of the criterion and shows no mistakes',
  },
  {
    value: 3,
    label: 'Highly Satisfactory',
    description:
      'Applicant fully demonstrates all aspects of the criterion and shows few minor mistakes',
  },
  {
    value: 2,
    label: 'Satisfactory',
    description:
      'Applicant demonstrates some aspects of the criterion and shows significant mistakes',
  },
  {
    value: 1,
    label: 'Unsatisfactory',
    description:
      'Applicant does not address important aspects of criterion and presented wrong information',
  },
];

export const DEFAULT_EVALUATION_RECOMMENDATION_BANDS: EvaluationRecommendationBand[] = [
  {
    code: 'passed',
    short_code: 'P',
    label: 'PASSED (P)',
    min_score: 3.0,
    max_score: 4.0,
  },
  {
    code: 're_evaluate',
    short_code: 'RE',
    label: 'RE-Evaluate (RE)',
    min_score: 2.5,
    max_score: 2.99,
  },
  {
    code: 're_train',
    short_code: 'RT',
    label: 'RE-Train (RT)',
    min_score: 2.0,
    max_score: 2.49,
  },
  {
    code: 'trial_assignment',
    short_code: 'TA',
    label: 'Trial Assignment (TA)',
    min_score: 1.0,
    max_score: 1.99,
  },
];

export const EVALUATION_RECOMMENDATION_META: Record<
  EvaluationRecommendation,
  {
    label: string;
    shortCode: string;
    rangeLabel: string;
    badgeVariant: 'default' | 'accent' | 'secondary' | 'destructive';
  }
> = {
  passed: {
    label: 'PASSED (P)',
    shortCode: 'P',
    rangeLabel: '3.00 – 4.00',
    badgeVariant: 'default',
  },
  re_evaluate: {
    label: 'RE-Evaluate (RE)',
    shortCode: 'RE',
    rangeLabel: '2.50 – 2.99',
    badgeVariant: 'accent',
  },
  re_train: {
    label: 'RE-Train (RT)',
    shortCode: 'RT',
    rangeLabel: '2.00 – 2.49',
    badgeVariant: 'secondary',
  },
  trial_assignment: {
    label: 'Trial Assignment (TA)',
    shortCode: 'TA',
    rangeLabel: '1.00 – 1.99',
    badgeVariant: 'destructive',
  },
  fail: {
    label: 'FAIL (F)',
    shortCode: 'F',
    rangeLabel: '1.00 – 1.99',
    badgeVariant: 'destructive',
  },
};

export const GUEST_SERVICE_RECOMMENDATION_BANDS: EvaluationRecommendationBand[] = [
  {
    code: 'passed',
    short_code: 'P',
    label: 'PASSED (P)',
    min_score: 3.0,
    max_score: 4.0,
  },
  {
    code: 're_evaluate',
    short_code: 'RE',
    label: 'RE-Evaluate (RE)',
    min_score: 2.5,
    max_score: 2.99,
  },
  {
    code: 're_train',
    short_code: 'RT',
    label: 'RE-Train (RT)',
    min_score: 2.0,
    max_score: 2.49,
  },
  {
    code: 'fail',
    short_code: 'F',
    label: 'FAIL (F)',
    min_score: 1.0,
    max_score: 1.99,
  },
];

export const GUEST_SERVICE_POSITION_OPTIONS = [
  'Usher (Guest Assistant)',
  'GIF (Guest Info Form) Collector',
  'Encoder',
  'GLC Redemption',
] as const;

function buildGuestServiceTemplate(defaultPositions: string[]): EvaluationTemplateConfig {
  return {
    title: 'Guest Service Evaluation Report',
    guidance_notes: [
      'This aims to assess if servant worker (SW) is equipped and knowledgeable of Welcome Center policies and procedures. May we objectively evaluate and help identify the strengths and weaknesses of the SW if it is aligned with our mission and vision.',
    ],
    metadata_fields: [
      {
        field_key: 'evaluated_positions',
        label: 'Position Evaluated',
        field_type: 'multi_select',
        options: [...GUEST_SERVICE_POSITION_OPTIONS],
        default_values: defaultPositions,
        is_required: true,
        is_active: true,
        display_order: 1,
      },
      {
        field_key: 'pc_names_verified',
        label: '10 PCs & Life Stages Listed / Verified (Manual)',
        field_type: 'checkbox',
        is_required: false,
        is_active: true,
        display_order: 2,
      },
      {
        field_key: 'pc_names_notes',
        label: '10 PCs & Life Stages Notes (Optional)',
        field_type: 'textarea',
        placeholder:
          'Optional: record count or list PC names & life stages verified with the applicant',
        is_required: false,
        is_active: true,
        display_order: 3,
      },
    ],
    rating_scale: DEFAULT_EVALUATION_RATING_SCALE,
    recommendation_bands: GUEST_SERVICE_RECOMMENDATION_BANDS,
    sections: [
      {
        section_key: 'attitude',
        roman_numeral: 'II',
        title: 'ATTITUDE',
        allow_na: false,
        is_active: true,
        display_order: 1,
        items: [
          {
            item_key: 'attitude_1',
            label: 'Serves with warm heart and a smile',
            is_active: true,
            display_order: 1,
          },
          {
            item_key: 'attitude_2',
            label: 'Greets the Guests and Volunteers encountered',
            is_active: true,
            display_order: 2,
          },
          {
            item_key: 'attitude_3',
            label: 'Shows interest in the task assigned',
            is_active: true,
            display_order: 3,
          },
          {
            item_key: 'attitude_4',
            label: 'Punctuality on duty',
            is_active: true,
            display_order: 4,
          },
          {
            item_key: 'attitude_5',
            label: 'Gives positive feedback for improvement',
            is_active: true,
            display_order: 5,
          },
        ],
      },
      {
        section_key: 'task_usher',
        roman_numeral: 'III-A',
        title: 'TASK: USHER (GUEST ASSISTANT)',
        allow_na: false,
        is_active: true,
        display_order: 2,
        visible_when_metadata: {
          field_key: 'evaluated_positions',
          includes_any: ['Usher (Guest Assistant)'],
        },
        items: [
          {
            item_key: 'usher_1',
            label: 'Welcomes and entertains Guests with enthusiasm',
            is_active: true,
            display_order: 1,
          },
          {
            item_key: 'usher_2',
            label: 'Exerts efforts to know the names and background of the PC',
            is_active: true,
            display_order: 2,
          },
          {
            item_key: 'usher_3',
            label: 'Knows whom to assign the Guests based on their Life Stage',
            is_active: true,
            display_order: 3,
          },
          {
            item_key: 'usher_4',
            label: 'Ensures that the Entrances are properly manned before leaving the post',
            is_active: true,
            display_order: 4,
          },
          {
            item_key: 'usher_5',
            label: 'Wears the proper dress code and is presentable',
            is_active: true,
            display_order: 5,
          },
        ],
      },
      {
        section_key: 'task_gif_collector',
        roman_numeral: 'III-B',
        title: 'TASK: GUEST INFO FORM COLLECTOR',
        allow_na: false,
        is_active: true,
        display_order: 3,
        visible_when_metadata: {
          field_key: 'evaluated_positions',
          includes_any: ['GIF (Guest Info Form) Collector'],
        },
        items: [
          {
            item_key: 'gif_1',
            label: 'Patiently waits for the PCs to submit their Guests GIF',
            is_active: true,
            display_order: 1,
          },
          {
            item_key: 'gif_2',
            label: 'Collect the filled out "Information Slip" form at the cue of the Sharer',
            is_active: true,
            display_order: 2,
          },
          {
            item_key: 'gif_3',
            label: 'Checks accuracy, completeness and signature of the guests and PC',
            is_active: true,
            display_order: 3,
          },
          {
            item_key: 'gif_4',
            label: 'Ensures that the penmanship and info written on the form is visible',
            is_active: true,
            display_order: 4,
          },
          {
            item_key: 'gif_5',
            label: 'Give the Guest Info Form immediately to the Bible Issuer',
            is_active: true,
            display_order: 5,
          },
          {
            item_key: 'gif_6',
            label:
              'Randomly check the completeness of the Bible Kit with the Gospel Tract inserted.',
            is_active: true,
            display_order: 6,
          },
          {
            item_key: 'gif_7',
            label: 'Turns over the correct number of Bible Kits to the right PC or Table',
            is_active: true,
            display_order: 7,
          },
        ],
      },
      {
        section_key: 'task_encoder',
        roman_numeral: 'III-C',
        title: 'TASK: ENCODER',
        allow_na: false,
        is_active: true,
        display_order: 4,
        visible_when_metadata: {
          field_key: 'evaluated_positions',
          includes_any: ['Encoder'],
        },
        items: [
          {
            item_key: 'encoder_1',
            label: 'Obtains the GIF documents from the Bible Kit Issuer by batch',
            is_active: true,
            display_order: 1,
          },
          {
            item_key: 'encoder_2',
            label: 'Correctly and accurately encodes GIF data to the Google Sheet',
            is_active: true,
            display_order: 2,
          },
          {
            item_key: 'encoder_3',
            label: 'Politely asks questions for any unreadable or unclear information',
            is_active: true,
            display_order: 3,
          },
          {
            item_key: 'encoder_4',
            label: 'Knows how to say thank you and is always grateful',
            is_active: true,
            display_order: 4,
          },
          {
            item_key: 'encoder_5',
            label: 'Learns and picks up very fast with minimal instruction',
            is_active: true,
            display_order: 5,
          },
        ],
      },
    ],
  };
}

export const DEFAULT_USHER_EVALUATION_TEMPLATE: EvaluationTemplateConfig =
  buildGuestServiceTemplate(['Usher (Guest Assistant)']);

export const DEFAULT_BACKROOM_EVALUATION_TEMPLATE: EvaluationTemplateConfig =
  buildGuestServiceTemplate([]);

export const DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE: EvaluationTemplateConfig = {
  title: 'Evaluation Report for Prayer Coach',
  guidance_notes: [
    'Please fill out the needed information accurately and completely.',
    'This aims to assess if the prayer coach (PC) is equipped and knowledgeable of Welcome Center policies and procedures. Kindly evaluate objectively and identify the strengths and weaknesses of the PC if it is aligned with our mission and vision.',
  ],
  metadata_fields: [
    {
      field_key: 'number_of_visitors',
      label: 'Number of Visitors',
      field_type: 'number',
      placeholder: 'e.g., 2',
      is_required: false,
      is_active: true,
      display_order: 1,
    },
  ],
  rating_scale: DEFAULT_EVALUATION_RATING_SCALE,
  recommendation_bands: DEFAULT_EVALUATION_RECOMMENDATION_BANDS,
  sections: [
    {
      section_key: 'greeting',
      roman_numeral: 'I',
      title: 'GREETING',
      allow_na: false,
      is_active: true,
      display_order: 1,
      items: [
        {
          item_key: 'greeting_1',
          label: 'Welcomes the visitor(s) warmly and with a smile',
          is_active: true,
          display_order: 1,
        },
        {
          item_key: 'greeting_2',
          label: 'Introduces himself and asks politely the name of the guest(s)',
          is_active: true,
          display_order: 2,
        },
        {
          item_key: 'greeting_3',
          label: 'Offers snacks cheerfully',
          is_active: true,
          display_order: 3,
        },
        {
          item_key: 'greeting_4',
          label:
            'Requests the guest to accomplish the information slip and explains briefly that he can write only information he is willing to share',
          is_active: true,
          display_order: 4,
        },
        {
          item_key: 'greeting_5',
          label: 'Volunteer fills up the small form and gives it to the ushers',
          is_active: true,
          display_order: 5,
        },
      ],
    },
    {
      section_key: 'icebreaker_small_talk_feedback',
      roman_numeral: 'II',
      title: 'ICEBREAKER / SMALL TALK / FEEDBACK',
      allow_na: false,
      is_active: true,
      display_order: 2,
      items: [
        {
          item_key: 'icebreaker_1',
          label: 'The sharer opens up a positive and meaningful conversation',
          is_active: true,
          display_order: 1,
        },
        {
          item_key: 'icebreaker_2',
          label:
            'A polite question is raised by the PC that makes the visitor feels comfortable and relaxed',
          is_active: true,
          display_order: 2,
        },
        {
          item_key: 'icebreaker_3',
          label: 'Asks encouragingly feedback regarding his/her experience at CCF',
          is_active: true,
          display_order: 3,
        },
        {
          item_key: 'icebreaker_4',
          label: 'Shares the mission, vision, and small group activities of CCF',
          is_active: true,
          display_order: 4,
        },
      ],
    },
    {
      section_key: 'gospel_sharing',
      roman_numeral: 'III',
      title: 'GOSPEL SHARING',
      allow_na: true,
      is_active: true,
      display_order: 3,
      items: [
        {
          item_key: 'gospel_1',
          label: "Ask the guest's permission before sharing the gospel and stick with it",
          is_active: true,
          display_order: 1,
        },
        {
          item_key: 'gospel_2',
          label:
            'Uses suitable material in gospel sharing based on the allotted time given by the guest (One Verse or Bookmark or Best Decision)',
          is_active: true,
          display_order: 2,
        },
        {
          item_key: 'gospel_3',
          label: 'The gospel is presented with clarity and organized manner',
          is_active: true,
          display_order: 3,
        },
        {
          item_key: 'gospel_4',
          label: 'The PC explains and leads the guest to the prayer of acceptance',
          is_active: true,
          display_order: 4,
        },
        {
          item_key: 'gospel_5',
          label: 'Ends the sharing session by praying for the guest',
          is_active: true,
          display_order: 5,
        },
        {
          item_key: 'gospel_6',
          label:
            'Fills out the reverse side of Guest Information Sheet and gives the completed form to Backroom Support',
          is_active: true,
          display_order: 6,
        },
      ],
    },
    {
      section_key: 'giveaways_closing',
      roman_numeral: 'IV',
      title: 'GIVEAWAYS / CLOSING',
      allow_na: false,
      is_active: true,
      display_order: 4,
      items: [
        {
          item_key: 'closing_1',
          label: 'Gives the gift and reads the welcome letter enthusiastically',
          is_active: true,
          display_order: 1,
        },
        {
          item_key: 'closing_2',
          label: 'Encourages the guest to come back and get the bible in his next visit',
          is_active: true,
          display_order: 2,
        },
        {
          item_key: 'closing_3',
          label: "Ends the guest's experience at the WC fruitfully and in reasonable time",
          is_active: true,
          display_order: 3,
        },
        {
          item_key: 'closing_4',
          label: 'Ushers the guest to the door and gives the reading materials',
          is_active: true,
          display_order: 4,
        },
        {
          item_key: 'closing_5',
          label: 'Uses the prescribed script in Welcoming the guest',
          is_active: true,
          display_order: 5,
        },
      ],
    },
  ],
};

export const DEFAULT_EVALUATION_TEMPLATES: EvaluationTemplatesMap = {
  'Prayer Coach': DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  Usher: DEFAULT_USHER_EVALUATION_TEMPLATE,
  'Backroom Support': DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
};

export function createBlankEvaluationTemplateForRole(role: string): EvaluationTemplateConfig {
  return {
    title: `Evaluation Report for ${role}`,
    guidance_notes: [
      'Please fill out the needed information accurately and completely.',
      `This aims to assess if the ${role} candidate is equipped and knowledgeable of Welcome Center policies and procedures.`,
    ],
    metadata_fields: [],
    rating_scale: DEFAULT_EVALUATION_RATING_SCALE.map((item) => ({ ...item })),
    recommendation_bands: DEFAULT_EVALUATION_RECOMMENDATION_BANDS.map((band) => ({ ...band })),
    sections: [
      {
        section_key: 'section_1',
        roman_numeral: 'I',
        title: 'GENERAL PERFORMANCE',
        allow_na: false,
        is_active: true,
        display_order: 1,
        items: [
          {
            item_key: 'section_1_item_1',
            label: 'Demonstrates readiness and alignment with Welcome Center procedures',
            is_active: true,
            display_order: 1,
          },
        ],
      },
    ],
  };
}

export function resolveEvaluationTemplates(
  templates?: EvaluationTemplatesMap | null,
): EvaluationTemplatesMap {
  if (!templates || Object.keys(templates).length === 0) {
    return { ...DEFAULT_EVALUATION_TEMPLATES };
  }
  return {
    ...DEFAULT_EVALUATION_TEMPLATES,
    ...templates,
  };
}

export function getEvaluationTemplateForRole(
  role: string | null | undefined,
  templates?: EvaluationTemplatesMap | null,
): EvaluationTemplateConfig | null {
  if (!role) return null;
  const resolved = resolveEvaluationTemplates(templates);
  return resolved[role] ?? null;
}

export interface EvaluationScoreSummary {
  totalScore: number | null;
  ratedItemsCount: number;
  naItemsCount: number;
  totalActiveItemsCount: number;
  unansweredItemsCount: number;
  computedRating: number | null;
  computedRecommendation: EvaluationRecommendation | null;
  sectionSummaries: Record<
    string,
    {
      totalScore: number;
      ratedCount: number;
      naCount: number;
      activeCount: number;
      average: number | null;
    }
  >;
}

export function resolveRecommendationBand(
  score: number | null,
  bands: EvaluationRecommendationBand[] = DEFAULT_EVALUATION_RECOMMENDATION_BANDS,
): EvaluationRecommendation | null {
  if (score === null) return null;
  const sorted = [...bands].sort((a, b) => b.min_score - a.min_score);
  for (const band of sorted) {
    if (score >= band.min_score && score <= band.max_score) {
      return band.code;
    }
  }
  for (const band of sorted) {
    if (score >= band.min_score) {
      return band.code;
    }
  }
  return sorted[sorted.length - 1]?.code ?? null;
}

export function isEvaluationSectionVisible(
  section: EvaluationSectionConfig,
  metadataResponses?: Record<string, EvaluationMetadataValue | undefined> | null,
): boolean {
  if (!section.is_active) return false;
  const rule = section.visible_when_metadata;
  if (!rule || !rule.field_key || rule.includes_any.length === 0) return true;
  const val = metadataResponses?.[rule.field_key];
  if (Array.isArray(val)) {
    return val.some((entry) => rule.includes_any.includes(entry));
  }
  if (typeof val === 'string') {
    return rule.includes_any.includes(val);
  }
  return false;
}

export function computeEvaluationScore(
  template: EvaluationTemplateConfig | null | undefined,
  ratings: Record<string, EvaluationCriterionRatingValue | undefined>,
  metadataResponses?: Record<string, EvaluationMetadataValue | undefined> | null,
): EvaluationScoreSummary {
  const sectionSummaries: EvaluationScoreSummary['sectionSummaries'] = {};

  if (!template) {
    return {
      totalScore: null,
      ratedItemsCount: 0,
      naItemsCount: 0,
      totalActiveItemsCount: 0,
      unansweredItemsCount: 0,
      computedRating: null,
      computedRecommendation: null,
      sectionSummaries,
    };
  }

  let totalScore = 0;
  let ratedItemsCount = 0;
  let naItemsCount = 0;
  let totalActiveItemsCount = 0;
  let unansweredItemsCount = 0;

  for (const section of template.sections) {
    if (!isEvaluationSectionVisible(section, metadataResponses)) continue;
    let secTotal = 0;
    let secRated = 0;
    let secNa = 0;
    let secActive = 0;

    for (const item of section.items) {
      if (!item.is_active) continue;
      secActive += 1;
      totalActiveItemsCount += 1;

      const value = ratings[item.item_key];
      if (value === 1 || value === 2 || value === 3 || value === 4) {
        secTotal += value;
        secRated += 1;
        totalScore += value;
        ratedItemsCount += 1;
      } else if (value === 'NA' && section.allow_na) {
        secNa += 1;
        naItemsCount += 1;
      } else {
        unansweredItemsCount += 1;
      }
    }

    sectionSummaries[section.section_key] = {
      totalScore: secTotal,
      ratedCount: secRated,
      naCount: secNa,
      activeCount: secActive,
      average: secRated > 0 ? Math.round((secTotal / secRated) * 100) / 100 : null,
    };
  }

  const computedRating =
    ratedItemsCount > 0 ? Math.round((totalScore / ratedItemsCount) * 100) / 100 : null;
  const computedRecommendation = resolveRecommendationBand(
    computedRating,
    template.recommendation_bands,
  );

  return {
    totalScore: ratedItemsCount > 0 ? totalScore : null,
    ratedItemsCount,
    naItemsCount,
    totalActiveItemsCount,
    unansweredItemsCount,
    computedRating,
    computedRecommendation,
    sectionSummaries,
  };
}
