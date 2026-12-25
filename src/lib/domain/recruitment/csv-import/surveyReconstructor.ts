import type { RecruitmentSurveyAnswer, SurveyQuestionItem } from '../types';

function normalizeSurveyLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeSurveyLabel(normalizedLabel: string): Set<string> {
  return new Set(
    normalizedLabel
      .split(' ')
      .map((token) => token.trim())
      .filter((token) => token.length > 0),
  );
}

function computeTokenJaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function reconstructDoctrinalSurvey(
  remarksRaw: string,
  scoreRaw: string,
  surveyQuestions: SurveyQuestionItem[],
): {
  survey_answers: Record<string, RecruitmentSurveyAnswer>;
  survey_score: number;
  survey_total: number;
  warnings: string[];
} {
  const activeQuestions = surveyQuestions.filter((q) => q.is_active !== false);
  const total = activeQuestions.length;
  const warnings: string[] = [];

  const remarkLines = remarksRaw
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const trimmedScore = scoreRaw.trim();
  const parsedScore = trimmedScore !== '' ? Number.parseInt(trimmedScore, 10) : Number.NaN;
  const hasValidScore = Number.isFinite(parsedScore) && parsedScore >= 0;
  const hasRemarks = remarkLines.length > 0;

  if (total === 0 || (!hasRemarks && !hasValidScore)) {
    return { survey_answers: {}, survey_score: 0, survey_total: 0, warnings };
  }

  if (!hasRemarks && hasValidScore) {
    const clampedScore = Math.min(parsedScore, total);
    if (clampedScore === total) {
      const surveyAnswers: Record<string, RecruitmentSurveyAnswer> = {};
      for (const question of activeQuestions) {
        surveyAnswers[question.field_key] = question.correct_answer;
      }
      return {
        survey_answers: surveyAnswers,
        survey_score: total,
        survey_total: total,
        warnings,
      };
    }

    warnings.push(
      `Doctrinal survey score is ${clampedScore}/${total} with no remarks listing missed questions.`,
    );
    return {
      survey_answers: {},
      survey_score: clampedScore,
      survey_total: total,
      warnings,
    };
  }

  const normalizedQuestions = activeQuestions.map((question) => {
    const normalizedLabel = normalizeSurveyLabel(question.label);
    return {
      question,
      normalizedLabel,
      tokens: tokenizeSurveyLabel(normalizedLabel),
    };
  });

  const surveyAnswers: Record<string, RecruitmentSurveyAnswer> = {};
  for (const question of activeQuestions) {
    surveyAnswers[question.field_key] = question.correct_answer;
  }

  for (const line of remarkLines) {
    const match = /^Answered\s+(True|False)\s+on\s+(.+)$/i.exec(line);
    if (!match) {
      warnings.push(`Unrecognized doctrinal survey remark: "${line}"`);
      continue;
    }

    const answer = match[1].toLowerCase() as RecruitmentSurveyAnswer;
    const normalizedRemarkLabel = normalizeSurveyLabel(match[2]);

    const exactMatch = normalizedQuestions.find(
      (entry) => entry.normalizedLabel === normalizedRemarkLabel,
    );
    let matchedQuestion = exactMatch?.question;

    if (!matchedQuestion && normalizedRemarkLabel.length > 0) {
      const partialMatches = normalizedQuestions.filter(
        (entry) =>
          entry.normalizedLabel.includes(normalizedRemarkLabel) ||
          normalizedRemarkLabel.includes(entry.normalizedLabel),
      );
      if (partialMatches.length === 1) {
        matchedQuestion = partialMatches[0].question;
      }
    }

    if (!matchedQuestion && normalizedRemarkLabel.length > 0) {
      const remarkTokens = tokenizeSurveyLabel(normalizedRemarkLabel);
      const scored = normalizedQuestions
        .map((entry) => ({
          question: entry.question,
          score: computeTokenJaccard(remarkTokens, entry.tokens),
        }))
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      const secondBestScore = scored[1]?.score ?? 0;
      if (best && best.score >= 0.55 && best.score - secondBestScore >= 0.15) {
        matchedQuestion = best.question;
      }
    }

    if (!matchedQuestion) {
      warnings.push(`Could not match doctrinal survey remark: "${line}"`);
      continue;
    }

    surveyAnswers[matchedQuestion.field_key] = answer;
  }

  let reconstructedScore = 0;
  for (const question of activeQuestions) {
    if (surveyAnswers[question.field_key] === question.correct_answer) {
      reconstructedScore += 1;
    }
  }

  if (hasValidScore && parsedScore !== reconstructedScore) {
    warnings.push(
      `Doctrinal survey score (${parsedScore}) differs from reconstructed score (${reconstructedScore}/${total}).`,
    );
  }

  return {
    survey_answers: surveyAnswers,
    survey_score: reconstructedScore,
    survey_total: total,
    warnings,
  };
}
