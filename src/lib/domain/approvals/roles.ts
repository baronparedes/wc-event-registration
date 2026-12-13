export type ApproverTargetType = 'user' | 'role';

export interface ApproverRoleOption {
  value: string;
  label: string;
  category: 'auth' | 'member';
}

export interface ApproverRoleCategory {
  title: string;
  items: ApproverRoleOption[];
}

export const APPROVER_ROLE_CATEGORIES: ApproverRoleCategory[] = [
  {
    title: 'Auth / Admin Roles',
    items: [
      { value: 'super_admin', label: 'Super Admin', category: 'auth' },
      { value: 'admin', label: 'Admin', category: 'auth' },
      { value: 'slod', label: 'SLOD', category: 'auth' },
      { value: 'vmt', label: 'VMT', category: 'auth' },
      { value: 'imt', label: 'IMT', category: 'auth' },
      { value: 'kiosk', label: 'Kiosk', category: 'auth' },
    ],
  },
  {
    title: 'Member / Volunteer Roles',
    items: [
      { value: 'Backroom Support', label: 'Backroom Support', category: 'member' },
      { value: 'IMT Support', label: 'IMT Support', category: 'member' },
      { value: 'OIC', label: 'OIC', category: 'member' },
      { value: 'Prayer Coach', label: 'Prayer Coach', category: 'member' },
      { value: 'Usher', label: 'Usher', category: 'member' },
      { value: 'VMT Support', label: 'VMT Support', category: 'member' },
    ],
  },
];

export const ALL_APPROVER_ROLES: ApproverRoleOption[] = APPROVER_ROLE_CATEGORIES.flatMap(
  (category) => category.items,
);

export function getApproverRoleLabel(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  const match = ALL_APPROVER_ROLES.find((r) => r.value.toLowerCase() === trimmed.toLowerCase());
  return match?.label ?? trimmed;
}
