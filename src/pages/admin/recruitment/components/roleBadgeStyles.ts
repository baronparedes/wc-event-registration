const ROLE_BADGE_CLASSES: Record<string, string> = {
  usher:
    'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/20 dark:text-sky-300',
  'prayer coach':
    'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/20 dark:text-violet-300',
  'vmt support':
    'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/20 dark:text-emerald-300',
  'imt support':
    'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/20 dark:text-indigo-300',
  'backroom support':
    'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-300',
};

const DEFAULT_ROLE_BADGE_CLASS =
  'border-primary/35 bg-primary/12 text-primary dark:border-primary/40 dark:bg-primary/20';

export function getRecruitmentRoleBadgeClassName(role?: string | null): string {
  const normalized = role?.trim().toLowerCase() ?? '';
  if (!normalized) return DEFAULT_ROLE_BADGE_CLASS;
  return ROLE_BADGE_CLASSES[normalized] ?? DEFAULT_ROLE_BADGE_CLASS;
}
