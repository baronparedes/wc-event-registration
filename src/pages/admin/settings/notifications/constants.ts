import { SERVICE_ROLES } from '@/pages/admin/services/constants';

export interface RoleGroupItem {
  value: string;
  label: string;
}

export interface RoleCategory {
  title: string;
  items: RoleGroupItem[];
}

export const DEFAULT_AUTH_ROLE_ITEMS: RoleGroupItem[] = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'slod', label: 'SLOD' },
  { value: 'vmt', label: 'VMT' },
  { value: 'imt', label: 'IMT' },
  { value: 'kiosk', label: 'Kiosk' },
];

export const MEMBER_VOLUNTEER_ROLE_ITEMS: RoleGroupItem[] = SERVICE_ROLES.map((role) => ({
  value: role,
  label: role,
}));

export const BROADCAST_ROLE_CATEGORIES: RoleCategory[] = [
  {
    title: 'Auth / Admin Roles',
    items: DEFAULT_AUTH_ROLE_ITEMS,
  },
  {
    title: 'Member / Volunteer Roles',
    items: MEMBER_VOLUNTEER_ROLE_ITEMS,
  },
];

export function buildBroadcastRoleCategories(authRoleOptions?: RoleGroupItem[]): RoleCategory[] {
  const mergedAuthItems: RoleGroupItem[] =
    authRoleOptions && authRoleOptions.length > 0 ? authRoleOptions : DEFAULT_AUTH_ROLE_ITEMS;

  return [
    {
      title: 'Auth / Admin Roles',
      items: mergedAuthItems,
    },
    {
      title: 'Member / Volunteer Roles',
      items: MEMBER_VOLUNTEER_ROLE_ITEMS,
    },
  ];
}

export const ALL_BROADCAST_ROLES = BROADCAST_ROLE_CATEGORIES.flatMap((cat) => cat.items);

export function getBroadcastRoleLabel(value: string, authRoleOptions?: RoleGroupItem[]): string {
  const dynamicMatch = authRoleOptions?.find((r) => r.value === value)?.label;
  if (dynamicMatch) {
    return dynamicMatch;
  }
  return ALL_BROADCAST_ROLES.find((r) => r.value === value)?.label ?? value;
}
