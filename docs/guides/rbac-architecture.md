# Role-Based Access Control (RBAC) Architecture

This guide documents the end-to-end Role-Based Access Control (RBAC) architecture across PostgreSQL (tables, RLS, and RPCs), Supabase Edge Functions, and the React frontend, including managed custom and system roles.

---

## 1. Overview & Single Source of Truth

The application enforces RBAC using **PostgreSQL as the single source of truth** for role definitions, role-to-permission grants, and user role assignments:

1. **Role Catalog (`public.admin_roles`)**: Stores both built-in system roles (`super_admin`, `admin`, `slod`, `vmt`, `imt`, `kiosk`) and custom roles with `key`, `label`, `description`, `is_system`, and `is_assignable` metadata.
2. **User Role Assignments (`public.admins`)**: Maps `auth.users.id` (`auth_user_id`) to a role key referencing `public.admin_roles(key)` (`ON DELETE RESTRICT`).
3. **Role Permission Matrix (`public.admin_role_permissions`)**: Maps each `role` (FK to `public.admin_roles(key)`, `ON DELETE CASCADE`) to its granted `permission` keys.
4. **Database Helper (`public.has_admin_permission(p_permission text)`)**: Evaluates whether the currently authenticated user (`auth.uid()`) holds a given permission.
5. **Auth Context RPC (`public.get_my_admin_auth_context()`)**: Returns `{ role, permissions: text[] }` for the active session user so the frontend consumes backend-resolved permissions directly.

```mermaid
flowchart TD
    AuthUser["Supabase Session (auth.uid())"]
    RolesTable["public.admin_roles (key, label, is_system, is_assignable)"]
    AdminsTable["public.admins (auth_user_id -> role)"]
    PermTable["public.admin_role_permissions (role -> permission)"]
    HasPerm["public.has_admin_permission(permission)"]
    AuthContextRPC["public.get_my_admin_auth_context()"]
    ListRolesRPC["public.list_rbac_roles()"]
    EdgeGuard["Edge Functions: requireAdminAccess()"]
    ManageRbac["Edge Function: manage-rbac-role"]
    FrontendState["Frontend: useAdminAuthQuery() & canAdminPerform()"]

    RolesTable --> AdminsTable
    RolesTable --> PermTable
    RolesTable --> ListRolesRPC
    AuthUser --> AdminsTable
    AdminsTable --> PermTable
    PermTable --> HasPerm
    PermTable --> AuthContextRPC
    PermTable --> EdgeGuard
    AuthContextRPC --> FrontendState
    HasPerm --> RLSPolicies["PostgreSQL RLS Policies & RPCs"]
    ManageRbac --> RolesTable
    ManageRbac --> PermTable
```

---

## 2. Built-in Roles & Default Permission Matrix

### Built-in System Roles (`public.admin_roles`)

| Role Key      | Default Label | Description                                                                                                                               | System? | Assignable? | Editable?               |
| :------------ | :------------ | :---------------------------------------------------------------------------------------------------------------------------------------- | :-----: | :---------: | :---------------------- |
| `super_admin` | Super Admin   | Full administrative access plus RBAC role and user assignment management (`/admin/settings/roles`). Protected from modification/deletion. |   Yes   |     No      | No (Protected)          |
| `admin`       | Admin         | Full read and write access across events, forms, members, services, approvals, recruitment, and settings.                                 |   Yes   |     Yes     | Label, desc, perms only |
| `slod`        | SLOD          | Service Leader of the Day. Read access to admin views plus saved views, CSV exports, services, and recruitment review/deployment.         |   Yes   |     Yes     | Label, desc, perms only |
| `vmt`         | VMT           | Volunteer Management Team. Recruitment pipeline reviewer with member directory, dashboard, walk-in intake, and connected app access.      |   Yes   |     Yes     | Label, desc, perms only |
| `imt`         | IMT           | Information Management Team. Read-only access to the member directory and dashboards.                                                     |   Yes   |     Yes     | Label, desc, perms only |
| `kiosk`       | Kiosk         | Dedicated check-in and walk-in registration operator for event attendance and recruitment intake.                                         |   Yes   |     Yes     | Label, desc, perms only |

Custom roles created by Super Admins have `is_system = false` and `is_assignable = true`.

### Default Permission Grants (`public.admin_role_permissions`)

| Permission Key (`AdminPermissionKey`) | `super_admin` | `admin` | `slod` | `vmt` | `imt` | `kiosk` |
| :------------------------------------ | :-----------: | :-----: | :----: | :---: | :---: | :-----: |
| `canManageAdminRoles`                 |      Yes      |   No    |   No   |  No   |  No   |   No    |
| `canViewAuditLogs`                    |      Yes      |   No    |   No   |  No   |  No   |   No    |
| `canWriteAdminData`                   |      Yes      |   Yes   |   No   |  No   |  No   |   No    |
| `canReadAdminData`                    |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canReadAdminMemberData`              |      Yes      |   Yes   |  Yes   |  Yes  |  Yes  |   No    |
| `canManageAttendanceSavedViews`       |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canExportAdminReports`               |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canViewMemberHistory`                |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canReadDashboard`                    |      Yes      |   Yes   |  Yes   |  Yes  |  Yes  |   No    |
| `canManageServices`                   |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canAccessAttendanceCheckIn`          |      Yes      |   Yes   |   No   |  No   |  No   |   Yes   |
| `canManageAppAccess`                  |      Yes      |   Yes   |   No   |  Yes  |  No   |   No    |
| `canReviewRecruitment`                |      Yes      |   Yes   |  Yes   |  Yes  |  No   |   No    |
| `canManageRecruitment`                |      Yes      |   Yes   |   No   |  Yes  |  No   |   No    |
| `canOverrideRecruitmentEndorsement`   |      Yes      |   Yes   |   No   |  No   |  No   |   No    |
| `canOverrideRecruitmentDetails`       |      Yes      |   Yes   |   No   |  No   |  No   |   No    |
| `canDeployRecruitment`                |      Yes      |   Yes   |  Yes   |  No   |  No   |   No    |
| `canSubmitRecruitmentApplication`     |      Yes      |   Yes   |   No   |  Yes  |  No   |   Yes   |

> **Note:** `canManageAdminRoles` and `canViewAuditLogs` are strictly exclusive to `super_admin` and cannot be granted to any other system or custom role.

---

## 3. PostgreSQL Layer (Tables, RLS & Security-Definer Functions)

Defined in:

- `supabase/migrations/20261101183000_create_admin_role_permissions_table.sql`
- `supabase/migrations/20261101183100_add_rbac_permission_helpers_and_rpc.sql`
- `supabase/migrations/20261220080035_create_admin_roles_table.sql`
- `supabase/migrations/20261220080104_add_rbac_roles_rpc_and_update_recruitment_helper.sql`
- `supabase/migrations/20261226050755_add_can_manage_recruitment_permission.sql`

### Key Constraints & Policies

- **`public.admin_roles`**:
  - `key` format enforced by `admin_roles_key_format` (`^[a-z][a-z0-9_]{1,49}$`).
  - `SELECT` allowed for authenticated users who exist in `public.admins`; all writes restricted to `service_role`.
- **`public.admins` & `public.admin_role_permissions`**:
  - `admins.role` references `public.admin_roles(key) ON DELETE RESTRICT` (blocks deleting any role currently assigned to users).
  - `admin_role_permissions.role` references `public.admin_roles(key) ON DELETE CASCADE`.
  - Super-admin insert/update RLS policies on `public.admins` dynamically verify `admin_roles.is_assignable = true`.

### SQL Permission & Role Helpers

- **`public.has_admin_permission(p_permission text)`**:
  Joins `public.admins` and `public.admin_role_permissions` for `auth.uid()` to check if `p_permission` is granted.
- **Role-Group Helpers (Backed by `has_admin_permission`)**:
  - `public.is_super_admin()` -> `public.has_admin_permission('canManageAdminRoles')`
  - `public.is_admin()` -> `public.has_admin_permission('canWriteAdminData')`
  - `public.is_admin_viewer()` -> `public.has_admin_permission('canReadAdminData')`
  - `public.is_admin_member_viewer()` -> `public.has_admin_permission('canReadAdminMemberData')`
  - `public.is_check_in_operator()` -> `public.has_admin_permission('canAccessAttendanceCheckIn')`
  - `public.is_recruitment_reviewer()` -> `public.has_admin_permission('canReviewRecruitment') or public.has_admin_permission('canManageRecruitment')`
  - `public.is_kiosk()` -> checks `role = 'kiosk'` on `public.admins` (used for kiosk-specific RLS policies).
- **Catalog RPC (`public.list_rbac_roles()`)**:
  Security-definer RPC callable by authenticated admins and `service_role`. Returns all rows from `public.admin_roles` joined with aggregated `permissions text[]` and `assigned_user_count bigint`.

---

## 4. Supabase Edge Functions Layer

Defined in:

- `supabase/functions/_shared/security/authGuards.ts` (`requireAdminAccess`)
- `supabase/functions/_shared/security/types.ts` (`ALL_ADMIN_PERMISSION_KEYS`, `ASSIGNABLE_ADMIN_PERMISSION_KEYS`)
- `supabase/functions/_shared/edge.ts` (`useEdgeHook`)
- `supabase/functions/manage-rbac-role/handler.ts` (Role CRUD)
- `supabase/functions/manage-admin-role/handler.ts` (User-to-role assignment)

### Request Authorization (`requireAdminAccess`)

Edge Functions with `requireAdmin: true` authorize callers against PostgreSQL:

1. **Permission-based guard (`requiredPermission`)**:
   ```ts
   const guard = await useEdgeHook({
     req,
     functionName: 'my-function',
     requireAdmin: true,
     requiredPermission: 'canExportAdminReports', // or array of AdminPermissionKey
   });
   ```
   `requireAdminAccess` verifies the caller's JWT, resolves their `role` from `public.admins`, and queries `public.admin_role_permissions` to confirm the role holds at least one of the required permissions.
2. **Default admin guard**:
   When `requireAdmin: true` is set without `requiredPermission` or `allowedRoles`, `requireAdminAccess` defaults to requiring `'canWriteAdminData'` in `public.admin_role_permissions`, so custom roles granted `canWriteAdminData` work automatically.
3. **Role allowlist (`allowedRoles`)**:
   Optional explicit role-name allowlist for endpoints that must remain bound to specific role keys.

### Managed Roles Edge Functions

- **`manage-rbac-role`** (requires `canManageAdminRoles`, rate-limited, audited via `logAdminAction`):
  - `action: 'create'` — Validates `key`, `label`, `description`, and `permissions` (strictly rejecting `super_admin`-exclusive permissions `canManageAdminRoles` and `canViewAuditLogs`). Returns `201`, or `409 ROLE_ALREADY_EXISTS` / `409 PROTECTED_ROLE`.
  - `action: 'update'` — Updates `label`, `description`, and replaces `admin_role_permissions` for any non-`super_admin` role (system or custom). Returns `200`, or `404 ROLE_NOT_FOUND` / `409 PROTECTED_ROLE`.
  - `action: 'delete'` — Deletes unassigned custom roles. Returns `200`, or `404 ROLE_NOT_FOUND` / `409 PROTECTED_ROLE` (for `is_system = true`) / `409 ROLE_IN_USE` (when users are assigned).
- **`manage-admin-role`** (requires `canManageAdminRoles`):
  - Validates target `role` dynamically against `public.admin_roles` (`is_assignable = true`) for `assign` and `update` actions (`400 INVALID_ROLE` if missing, `409 PROTECTED_ROLE` if not assignable or targeting an existing `super_admin`).

---

## 5. Frontend Layer & Admin UI

Defined in:

- `src/lib/domain/auth/types.ts` (`AdminRole = string`, `RbacRoleItem`, `ALL_ADMIN_PERMISSION_KEYS`, `ASSIGNABLE_ADMIN_PERMISSION_KEYS`)
- `src/lib/domain/auth/permissionCatalog.ts` (`PERMISSION_CATALOG_GROUPS`, `PERMISSION_LABEL_MAP`)
- `src/lib/domain/auth/api.ts` (`fetchMyAdminAuthContext`, `fetchRbacRoles`, `manageRbacRole`, `manageAdminRole`)
- `src/lib/domain/auth/permissions.ts` (`canAdminPerform`)
- `src/hooks/domain/auth/useAdminAuthQuery.ts` (`useAdminAuthQuery`, returning `can(permission)`)
- `src/hooks/domain/auth/useRbacRolesQuery.ts` & `useManageRbacRoleMutation.ts`
- `src/config/constants/routes.ts` (`APP_ROUTE_DEFINITIONS`)
- `src/app/router.tsx` (`RequireAdminAuth`)

### How the Frontend Resolves & Checks Permissions

1. **Session & Context Resolution**:
   `useAdminAuthQuery()` calls `fetchAdminAuthState()`, which invokes `get_my_admin_auth_context` and returns `{ isAuthenticated, session, adminRole, permissions }`. There is **no** static role-to-permission fallback; `canAdminPerform` strictly requires backend-returned `permissions`.
2. **Route Guards (`RequireAdminAuth`)**:
   Routes in `src/config/constants/routes.ts` declare `requiredPermission` (single key or array where any match grants access). `RequireAdminAuth` evaluates `can(requiredPermission)` from `useAdminAuthQuery()`.
3. **Component UI Gating**:
   Components destructure `const { can } = useAdminAuthQuery()` and check permissions (e.g., `can('canWriteAdminData')`, `can('canReviewRecruitment')`, `can('canDeployRecruitment')`) to conditionally render action buttons, navigation tabs, and forms.

### Role Management UI (`/admin/settings/roles`)

Restricted to `canManageAdminRoles` (`super_admin`), organized into two tabs:

1. **User Assignments Tab**:
   - Lists assigned users (`ListTable` on desktop, `MobileRoleCard` on mobile) with `AssignRoleDialog`, `EditRoleDialog`, and revoke confirmation.
   - Role dropdowns load assignable roles dynamically from `useRbacRolesQuery()`.
2. **Roles & Permissions Tab**:
   - Lists all roles from `useRbacRolesQuery()` (`RbacRolesTabContent` / `MobileRbacRoleCard`) with `System` vs `Custom` badges, permission counts, and assigned user counts.
   - `RoleFormDialog` supports creating custom roles (auto-generating an editable `snake_case` key from the role name, immutable once saved) and editing permissions/label/description on custom and non-`super_admin` built-in roles.
   - `BroadcastRoleMultiSelect` on `/admin/settings/notifications` also consumes `useRbacRolesQuery()` so custom roles can be targeted by broadcast notifications.

---

## 6. Guardrails & Future Multi-Role Extensibility

### Guardrails Enforced End-to-End

- `super_admin` cannot be edited, deleted, assigned, or revoked via UI or Edge Functions.
- `canManageAdminRoles` and `canViewAuditLogs` cannot be granted to any role other than `super_admin` (enforced by Zod schema in `manage-rbac-role` via `ASSIGNABLE_ADMIN_PERMISSION_KEYS` and omitted from `PERMISSION_CATALOG_GROUPS`).
- System roles (`is_system = true`) cannot be deleted.
- Custom roles cannot be deleted while assigned to any user (`ON DELETE RESTRICT` + `409 ROLE_IN_USE` + disabled delete action in UI).

### Multi-Role Readiness

Currently, `public.admins` enforces one role per user (`auth_user_id` unique). Because role definitions live in `public.admin_roles`, permission evaluation flows through `has_admin_permission()` / `get_my_admin_auth_context()`, and frontend/Edge Function guards check `permissions[]` rather than single role strings, extending to multiple roles per user in the future only requires introducing a join table (e.g., `public.admin_user_roles`) and updating the join inside `has_admin_permission()` and `get_my_admin_auth_context()`.
