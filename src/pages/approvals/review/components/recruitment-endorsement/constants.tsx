import type { ReactNode } from 'react';

import { BookOpen, ClipboardCheck, HeartHandshake, ShieldAlert, UserCheck } from 'lucide-react';

import { formatAnswerValue, parseRatingLabels } from '@/lib/domain/dynamic-fields';
import type { RecruitmentEndorsementReviewDetails } from '@/lib/domain/recruitment';

export type EndorsementQuestion =
  RecruitmentEndorsementReviewDetails['endorsement_questions'][number];

export type ThematicGroup = {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  match: (fieldKey: string) => boolean;
};

export type GroupedEndorsementQuestions = Array<{
  group: ThematicGroup;
  questions: EndorsementQuestion[];
}>;

export const THEMATIC_GROUPS: ThematicGroup[] = [
  {
    id: 'dgroup_relationship',
    title: 'Leader & DGroup Relationship',
    description: 'Verify your disciple-maker relationship and involvement in your DGroup.',
    icon: <HeartHandshake className="h-4 w-4 text-primary" />,
    match: (key) =>
      [
        'leader_full_name',
        'disciple_dgroup_since',
        'is_disciple_dgroup_leader',
        'disciple_led_dgroup_since',
      ].includes(key),
  },
  {
    id: 'spiritual_character',
    title: 'Spiritual Maturity & Character Evaluation',
    description: 'Evaluate spiritual disciplines, private life, and walk with God.',
    icon: <BookOpen className="h-4 w-4 text-primary" />,
    match: (key) => key.startsWith('eval_'),
  },
  {
    id: 'growth_assessment',
    title: 'Disciple Growth & Assessment',
    description: 'Share observed strengths, weaknesses, and areas for improvement.',
    icon: <ClipboardCheck className="h-4 w-4 text-primary" />,
    match: (key) =>
      ['disciple_strengths', 'disciple_weaknesses', 'disciple_improvements'].includes(key),
  },
  {
    id: 'credibility_concerns',
    title: 'Ministry Credibility & Concerns',
    description: 'Disclose any potential concerns that may impact their ministry role.',
    icon: <ShieldAlert className="h-4 w-4 text-primary" />,
    match: (key) => ['credibility_concerns', 'credibility_concerns_details'].includes(key),
  },
  {
    id: 'recommendation_attestation',
    title: 'Attestation & Recommendation',
    description: 'Formal ministry recommendation and leader attestation commitment.',
    icon: <UserCheck className="h-4 w-4 text-primary" />,
    match: (key) =>
      [
        'recommendation_decision',
        'recommendation_comments',
        'leader_attestation_statement',
        'attestation_comments',
      ].includes(key),
  },
];

export const LEADER_ATTESTATION_MARKDOWN = `# The following statements are for your disciple

**Is a committed member of my DGroup.**

1. Saved by grace through faith in Jesus and experiencing life transformation.
2. Pursues spiritual disciplines such as consistent prayer and quiet time.
3. Does his/her best to honor God through a daily lifestyle that is above reproach and does not indulge in worldly pleasures or gossip.
4. Practices sexual purity and forgiveness.
5. Not involved in a romantic relationship with an unbeliever.
6. Manages his/her finances well by minimizing debt and tithing regularly.
7. Does his/her best to live a life of integrity in public, private, and social media.
8. Has a teachable and humble heart, open to accountability and correction by his/her DGroup and ministry leader.
9. Wants to be used by God to disciple others and help to disciple others.
10. Finished GLC 1 and attended a True Life Retreat. If he/she has not attended True Life yet, He/she commits to attend True Life within the year and allows his/her Dleader or District Head to monitor his/her progress.
11. Knows by heart CCF’s mission and vision.

I commit to supporting my disciple by regularly praying for, mentoring, and checking up on him/her as he/she volunteers in the Welcome Center throughout the year. I also consent to be contacted by the Welcome Center leadership to discuss the growth and walk of my disciple as the need arises throughout the volunteer period.`;

export function formatCreatedAt(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export function isMonthYearField(question: EndorsementQuestion): boolean {
  if (
    question.field_key === 'disciple_dgroup_since' ||
    question.field_key === 'disciple_led_dgroup_since'
  ) {
    return true;
  }
  const pattern = (question.validation_rules as Record<string, unknown> | undefined)?.pattern;
  return typeof pattern === 'string' && pattern.includes('Jan|Feb|Mar');
}

export function displayAnswer(question: EndorsementQuestion, value: unknown) {
  if (question.field_type === 'rating' && value != null && value !== '') {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isNaN(numeric) && numeric > 0) {
      const labels = parseRatingLabels(question.help_text);
      const meaning = labels[numeric];
      if (meaning) {
        return `${numeric} — ${meaning}`;
      }
      return String(numeric);
    }
  }

  return formatAnswerValue(
    question.field_type,
    { answer_json: value },
    { options: question.options, rules: question.validation_rules },
  );
}

export function groupQuestions(questions: EndorsementQuestion[]): GroupedEndorsementQuestions {
  const groups: GroupedEndorsementQuestions = [];
  const assignedKeys = new Set<string>();

  for (const group of THEMATIC_GROUPS) {
    const matching = questions.filter((q) => group.match(q.field_key));
    if (matching.length > 0) {
      groups.push({ group, questions: matching });
      matching.forEach((q) => assignedKeys.add(q.field_key));
    }
  }

  const unassigned = questions.filter((q) => !assignedKeys.has(q.field_key));
  if (unassigned.length > 0) {
    groups.push({
      group: {
        id: 'general',
        title: 'General Questions',
        description: 'Additional questionnaire fields.',
        icon: <ClipboardCheck className="h-4 w-4 text-primary" />,
        match: () => true,
      },
      questions: unassigned,
    });
  }

  return groups;
}
