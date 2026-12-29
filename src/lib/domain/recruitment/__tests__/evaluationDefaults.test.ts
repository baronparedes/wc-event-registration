import { describe, expect, it } from 'vitest';

import {
  DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
  DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  DEFAULT_USHER_EVALUATION_TEMPLATE,
  computeEvaluationScore,
  createBlankEvaluationTemplateForRole,
  getEvaluationTemplateForRole,
  resolveEvaluationTemplates,
  resolveRecommendationBand,
} from '../evaluationDefaults';

describe('evaluationDefaults', () => {
  it('seeds Prayer Coach template with 4 sections and 20 active criteria', () => {
    const activeItems = DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections.flatMap((section) =>
      section.items.filter((item) => item.is_active),
    );
    expect(DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections).toHaveLength(4);
    expect(activeItems).toHaveLength(20);
    expect(
      DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections.find(
        (s) => s.section_key === 'gospel_sharing',
      )?.allow_na,
    ).toBe(true);
  });

  it('computes score excluding NA items from denominator', () => {
    const ratings: Record<string, 1 | 2 | 3 | 4 | 'NA'> = {};
    for (const section of DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections) {
      for (const item of section.items) {
        ratings[item.item_key] = section.allow_na ? 'NA' : 4;
      }
    }

    const result = computeEvaluationScore(DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE, ratings);
    expect(result.totalActiveItemsCount).toBe(20);
    expect(result.naItemsCount).toBe(6);
    expect(result.ratedItemsCount).toBe(14);
    expect(result.unansweredItemsCount).toBe(0);
    expect(result.totalScore).toBe(56);
    expect(result.computedRating).toBe(4);
    expect(result.computedRecommendation).toBe('passed');
  });

  it('maps score bands accurately to P, RE, RT, TA', () => {
    expect(resolveRecommendationBand(3.0)).toBe('passed');
    expect(resolveRecommendationBand(4.0)).toBe('passed');
    expect(resolveRecommendationBand(2.99)).toBe('re_evaluate');
    expect(resolveRecommendationBand(2.5)).toBe('re_evaluate');
    expect(resolveRecommendationBand(2.49)).toBe('re_train');
    expect(resolveRecommendationBand(2.0)).toBe('re_train');
    expect(resolveRecommendationBand(1.99)).toBe('trial_assignment');
    expect(resolveRecommendationBand(1.0)).toBe('trial_assignment');
    expect(resolveRecommendationBand(null)).toBeNull();
  });

  it('returns null for unconfigured roles while preserving Prayer Coach, Usher, and Backroom Support defaults', () => {
    expect(getEvaluationTemplateForRole('Prayer Coach')).toBeTruthy();
    expect(getEvaluationTemplateForRole('Usher')).toBeTruthy();
    expect(getEvaluationTemplateForRole('Backroom Support')).toBeTruthy();
    expect(getEvaluationTemplateForRole('IMT Support')).toBeNull();

    const customImt = createBlankEvaluationTemplateForRole('IMT Support');
    const merged = resolveEvaluationTemplates({ 'IMT Support': customImt });
    expect(merged['Prayer Coach']).toBeTruthy();
    expect(merged['IMT Support']?.title).toBe('Evaluation Report for IMT Support');
    expect(getEvaluationTemplateForRole(null)).toBeNull();
  });

  it('scores Guest Service templates dynamically based on selected evaluated_positions and maps FAIL (F) band', () => {
    const usherScore = computeEvaluationScore(
      DEFAULT_USHER_EVALUATION_TEMPLATE,
      { attitude_1: 1, usher_1: 2 },
      { evaluated_positions: ['Usher (Guest Assistant)'] },
    );
    expect(usherScore.totalActiveItemsCount).toBe(10); // 5 Attitude + 5 Usher
    expect(usherScore.computedRating).toBe(1.5);
    expect(usherScore.computedRecommendation).toBe('fail');

    const backroomGifScore = computeEvaluationScore(
      DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
      {},
      { evaluated_positions: ['GIF (Guest Info Form) Collector', 'GLC Redemption'] },
    );
    expect(backroomGifScore.totalActiveItemsCount).toBe(12); // 5 Attitude + 7 GIF Collector

    const glcOnlyScore = computeEvaluationScore(
      DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
      {},
      { evaluated_positions: ['GLC Redemption'] },
    );
    expect(glcOnlyScore.totalActiveItemsCount).toBe(5); // Attitude only

    const stringValScore = computeEvaluationScore(
      DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
      {},
      { evaluated_positions: 'Encoder' },
    );
    expect(stringValScore.totalActiveItemsCount).toBe(10); // 5 Attitude + 5 Encoder

    const missingValScore = computeEvaluationScore(DEFAULT_BACKROOM_EVALUATION_TEMPLATE, {}, {});
    expect(missingValScore.totalActiveItemsCount).toBe(5); // Attitude only when none selected
  });

  it('handles null template, inactive sections/items, and boundary score bands', () => {
    const empty = computeEvaluationScore(null, {});
    expect(empty.computedRating).toBeNull();
    expect(empty.totalActiveItemsCount).toBe(0);

    const partialTemplate = {
      ...DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
      sections: [
        {
          ...DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections[0],
          is_active: false,
        },
        {
          ...DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections[1],
          items: [
            { ...DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections[1].items[0], is_active: false },
            DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE.sections[1].items[1],
          ],
        },
      ],
    };
    const res = computeEvaluationScore(partialTemplate, {});
    expect(res.totalActiveItemsCount).toBe(1);
    expect(res.unansweredItemsCount).toBe(1);

    expect(resolveRecommendationBand(2.995)).toBe('re_evaluate');
    expect(resolveRecommendationBand(0.5)).toBe('trial_assignment');
  });
});
