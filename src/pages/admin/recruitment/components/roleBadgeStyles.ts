import type { BadgeVariant } from '@/components/ui';

const ROLE_BADGE_VARIANTS: Record<string, BadgeVariant> = {
  usher: 'default',
  'prayer coach': 'tertiary',
  'vmt support': 'secondary',
  'imt support': 'accent',
  'backroom support': 'primaryOutline',
};

export function getRecruitmentRoleBadgeVariant(role?: string | null): BadgeVariant {
  const normalized = role?.trim().toLowerCase() ?? '';
  if (!normalized) return 'default';
  return ROLE_BADGE_VARIANTS[normalized] ?? 'default';
}
