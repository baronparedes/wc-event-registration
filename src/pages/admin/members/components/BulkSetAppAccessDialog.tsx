import { useEffect, useRef, useState } from 'react';

import { Check, Search, User, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  Dialog,
  FormSelectField,
} from '@/components/ui';
import {
  useActiveMemberRoleCountsQuery,
  useActiveMembersByRolesQuery,
  useAppAccessMemberSearchQuery,
  useBulkSetAppAccessMutation,
  useConnectedAppsQuery,
} from '@/hooks/domain/connected-apps';
import { useDebounceSearch, useDropdownPlacement } from '@/hooks/utils';
import type { AppAccessTargetMember } from '@/lib/domain/connected-apps';
import { SERVICE_ROLES } from '@/pages/admin/services/constants';

export interface BulkSetAppAccessDialogProps {
  isOpen: boolean;
  initialAppSlug?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

type TargetMode = 'members' | 'roles';

export function BulkSetAppAccessDialog({
  isOpen,
  initialAppSlug,
  onClose,
  onSuccess,
}: BulkSetAppAccessDialogProps) {
  const appsQuery = useConnectedAppsQuery(isOpen);
  const bulkMutation = useBulkSetAppAccessMutation();

  const [targetMode, setTargetMode] = useState<TargetMode>('members');
  const [selectedMembers, setSelectedMembers] = useState<AppAccessTargetMember[]>([]);
  const [selectedVolunteerRoles, setSelectedVolunteerRoles] = useState<string[]>([]);
  const [selectedAppSlug, setSelectedAppSlug] = useState(initialAppSlug ?? '');
  const [actionMode, setActionMode] = useState<'enable' | 'revoke'>('enable');
  const [selectedAppRole, setSelectedAppRole] = useState('');

  // Member search state
  const { searchTerm, setSearchTerm, debouncedSearchTerm, clearSearch } = useDebounceSearch({
    delayMs: 250,
  });
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const memberSearchQuery = useAppAccessMemberSearchQuery(
    debouncedSearchTerm,
    isOpen && targetMode === 'members' && searchDropdownOpen,
  );
  const roleCountsQuery = useActiveMemberRoleCountsQuery(isOpen && targetMode === 'roles');
  const roleMembersQuery = useActiveMembersByRolesQuery(
    selectedVolunteerRoles,
    isOpen && targetMode === 'roles',
  );

  const searchResults = memberSearchQuery.data ?? [];
  const isSearchLoading =
    memberSearchQuery.isLoading ||
    memberSearchQuery.isFetching ||
    searchTerm.trim() !== debouncedSearchTerm.trim();

  const { containerRef, opensUpward, prepareOpenDirection } = useDropdownPlacement({
    isOpen: searchDropdownOpen,
    optionCount: searchResults.length || 4,
    includesPlaceholder: true,
  });

  useEffect(() => {
    if (!searchDropdownOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSearchDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [containerRef, searchDropdownOpen]);

  const apps = (appsQuery.data ?? []).filter((app) => app.is_active);
  const effectiveAppSlug = selectedAppSlug || initialAppSlug || apps[0]?.slug || '';
  const selectedApp = apps.find((app) => app.slug === effectiveAppSlug) ?? null;

  const appOptions = apps.map((app) => ({
    value: app.slug,
    label: app.name,
  }));

  const appRoleOptions = (selectedApp?.allowed_roles ?? []).map((role) => ({
    value: role,
    label: role,
  }));

  const effectiveAppRole = selectedAppRole || selectedApp?.allowed_roles[0] || '';

  // Combine standard SERVICE_ROLES with any additional active roles in DB
  const roleCountMap = new Map<string, number>();
  for (const role of SERVICE_ROLES) {
    roleCountMap.set(role, 0);
  }
  for (const item of roleCountsQuery.data ?? []) {
    roleCountMap.set(item.role, item.count);
  }
  const availableRoleOptions = Array.from(roleCountMap.entries()).map(([role, count]) => ({
    role,
    count,
  }));

  const selectedMemberIdSet = new Set(selectedMembers.map((m) => m.id));
  const roleMatchedMembers = roleMembersQuery.data ?? [];

  const targetUserIds =
    targetMode === 'members'
      ? selectedMembers.map((m) => m.id)
      : roleMatchedMembers.map((m) => m.id);

  const isResolvingRoleMembers =
    targetMode === 'roles' &&
    selectedVolunteerRoles.length > 0 &&
    (roleMembersQuery.isLoading || roleMembersQuery.isFetching);

  function resetDialogState() {
    setTargetMode('members');
    setSelectedMembers([]);
    setSelectedVolunteerRoles([]);
    setSelectedAppSlug(initialAppSlug ?? '');
    setActionMode('enable');
    setSelectedAppRole('');
    clearSearch();
    setSearchDropdownOpen(false);
    setHighlightedIndex(0);
    bulkMutation.reset();
  }

  function handleClose() {
    resetDialogState();
    onClose();
  }

  function handleToggleMember(member: AppAccessTargetMember) {
    setSelectedMembers((prev) => {
      if (prev.some((item) => item.id === member.id)) {
        return prev.filter((item) => item.id !== member.id);
      }
      return [...prev, member];
    });
  }

  function handleRemoveMember(memberId: string) {
    setSelectedMembers((prev) => prev.filter((item) => item.id !== memberId));
  }

  function handleToggleVolunteerRole(role: string) {
    setSelectedVolunteerRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!searchDropdownOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        prepareOpenDirection();
        setSearchDropdownOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1 < searchResults.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : searchResults.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = searchResults[highlightedIndex];
      if (target) {
        handleToggleMember(target);
      }
    } else if (e.key === 'Escape') {
      setSearchDropdownOpen(false);
    }
  }

  async function handleApply() {
    if (!effectiveAppSlug || targetUserIds.length === 0) return;

    const isEnabling = actionMode === 'enable';
    const roles = isEnabling && effectiveAppRole ? [effectiveAppRole] : [];
    const actionLabel = isEnabling ? 'Enabled' : 'Revoked';
    const appDisplayName = selectedApp?.name ?? effectiveAppSlug;

    try {
      const count = await bulkMutation.mutateAsync({
        appSlug: effectiveAppSlug,
        userIds: targetUserIds,
        enabled: isEnabling,
        roles,
      });
      toast.success(
        `${actionLabel} ${appDisplayName} access for ${count} ${count === 1 ? 'member' : 'members'}.`,
      );
      onSuccess?.();
      handleClose();
    } catch {
      // Displayed in AlertBanner
    }
  }

  const memberUnit = targetUserIds.length === 1 ? 'Member' : 'Members';
  let submitLabel = actionMode === 'revoke' ? 'Revoke Access' : 'Enable Access';
  if (bulkMutation.isPending) {
    submitLabel = 'Updating…';
  } else if (isResolvingRoleMembers) {
    submitLabel = 'Loading members…';
  } else if (targetUserIds.length > 0) {
    submitLabel =
      actionMode === 'revoke'
        ? `Revoke for ${targetUserIds.length} ${memberUnit}`
        : `Enable for ${targetUserIds.length} ${memberUnit}`;
  }

  let dialogBodyContent: React.ReactNode;
  if (appsQuery.isLoading) {
    dialogBodyContent = (
      <p className="py-4 text-center text-sm text-muted">Loading connected apps…</p>
    );
  } else if (apps.length === 0) {
    dialogBodyContent = (
      <AlertBanner
        variant="info"
        title="No active connected apps"
        description="Register and activate a connected app in Settings → Connected Apps first."
      />
    );
  } else {
    let searchDropdownBody: React.ReactNode;
    if (isSearchLoading) {
      searchDropdownBody = (
        <div className="py-4 text-center text-xs text-muted">Searching members…</div>
      );
    } else if (memberSearchQuery.isError) {
      searchDropdownBody = (
        <div className="py-4 text-center text-xs text-danger">
          {memberSearchQuery.error.message}
        </div>
      );
    } else if (searchResults.length === 0) {
      searchDropdownBody = (
        <div className="py-4 text-center text-xs text-muted">No active members found.</div>
      );
    } else {
      searchDropdownBody = searchResults.map((member, index) => {
        const isSelected = selectedMemberIdSet.has(member.id);
        const isHighlighted = index === highlightedIndex;
        return (
          <button
            key={member.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            onClick={() => handleToggleMember(member)}
            onMouseEnter={() => setHighlightedIndex(index)}
            className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
              isHighlighted ? 'bg-primary/10' : 'hover:bg-surface-hover'
            }`}
          >
            <Avatar name={member.full_name} avatarObjectKey={member.avatar_object_key} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium text-text">{member.full_name}</p>
                {member.role && (
                  <Badge variant="secondary" className="shrink-0 text-[11px]">
                    {member.role}
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted">{member.email || member.member_id}</p>
            </div>
            {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
          </button>
        );
      });
    }

    let roleSummaryContent: React.ReactNode;
    if (isResolvingRoleMembers) {
      roleSummaryContent = 'Counting matching active members…';
    } else if (roleMembersQuery.isError) {
      roleSummaryContent = <span className="text-danger">{roleMembersQuery.error.message}</span>;
    } else {
      roleSummaryContent = (
        <>
          <span className="font-semibold text-text">{roleMatchedMembers.length}</span> active{' '}
          {roleMatchedMembers.length === 1 ? 'member' : 'members'} across{' '}
          {selectedVolunteerRoles.length} {selectedVolunteerRoles.length === 1 ? 'role' : 'roles'}{' '}
          will be updated.
        </>
      );
    }

    dialogBodyContent = (
      <>
        {/* Target Mode Switcher */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-text">Assign To</span>
          <ButtonGroup<TargetMode>
            fullWidth
            size="md"
            ariaLabel="Assignment target mode"
            value={targetMode}
            onChange={(nextMode) => {
              setTargetMode(nextMode);
              setSearchDropdownOpen(false);
            }}
            options={[
              {
                value: 'members',
                label: 'Specific Members',
                icon: <User className="h-4 w-4" aria-hidden="true" />,
              },
              {
                value: 'roles',
                label: 'By Role',
                icon: <Users className="h-4 w-4" aria-hidden="true" />,
              },
            ]}
          />
        </div>

        {/* Primary Input: Specific Members Picker */}
        {targetMode === 'members' && (
          <div className="space-y-3" ref={containerRef}>
            <div className="relative">
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3.5 flex items-center text-muted">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  role="combobox"
                  aria-label="Search members"
                  aria-expanded={searchDropdownOpen}
                  aria-controls="app-access-member-listbox"
                  aria-autocomplete="list"
                  value={searchTerm}
                  placeholder="Search members by name, nickname, email, or member ID..."
                  onFocus={() => {
                    prepareOpenDirection();
                    setSearchDropdownOpen(true);
                  }}
                  onClick={() => {
                    prepareOpenDirection();
                    setSearchDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    prepareOpenDirection();
                    setSearchDropdownOpen(true);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-9 text-sm text-text placeholder:text-muted/60 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Clear member search"
                    onClick={() => {
                      clearSearch();
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-surface-hover hover:text-text"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {searchDropdownOpen && (
                <div
                  id="app-access-member-listbox"
                  role="listbox"
                  aria-label="Member search results"
                  className={`absolute left-0 right-0 z-30 max-h-60 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg divide-y divide-border/20 ${
                    opensUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                  }`}
                >
                  {searchDropdownBody}
                </div>
              )}
            </div>

            {/* Selected Member Chips */}
            {selectedMembers.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>{selectedMembers.length} member(s) selected</span>
                  {selectedMembers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedMembers([])}
                      className="font-medium text-muted hover:text-text"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto pr-1">
                  {selectedMembers.map((member) => (
                    <span
                      key={member.id}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle py-1 pl-1.5 pr-2.5 text-xs font-medium text-text"
                    >
                      <Avatar
                        name={member.full_name}
                        avatarObjectKey={member.avatar_object_key}
                        size="xs"
                      />
                      <span className="max-w-[160px] truncate">{member.full_name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${member.full_name}`}
                        onClick={() => handleRemoveMember(member.id)}
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-text"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">
                Search and click members above to add them to this update.
              </p>
            )}
          </div>
        )}

        {/* Primary Input: By Role Selector */}
        {targetMode === 'roles' && (
          <div className="space-y-3">
            {roleCountsQuery.isError ? (
              <AlertBanner
                variant="error"
                title="Unable to load member roles"
                description={roleCountsQuery.error.message}
              />
            ) : (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Volunteer roles">
                {availableRoleOptions.map(({ role, count }) => {
                  const isSelected = selectedVolunteerRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleToggleVolunteerRole(role)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-surface text-text hover:bg-surface-hover'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>{role}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs ${
                          isSelected ? 'bg-primary/15 text-primary' : 'bg-surface-subtle text-muted'
                        }`}
                      >
                        {roleCountsQuery.isLoading ? '…' : count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedVolunteerRoles.length > 0 ? (
              <p className="text-xs text-muted">{roleSummaryContent}</p>
            ) : (
              <p className="text-xs text-muted">
                Select one or more volunteer roles to update all active members in those roles.
              </p>
            )}
          </div>
        )}

        {/* Secondary Settings: App, Action, App Role */}
        <div className="space-y-4 border-t border-border pt-4">
          <FormSelectField
            label="Connected App"
            placeholder=""
            options={appOptions}
            value={effectiveAppSlug}
            onChange={(slug) => {
              setSelectedAppSlug(slug);
              setSelectedAppRole('');
            }}
          />

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-text">Action</span>
            <ButtonGroup<'enable' | 'revoke'>
              fullWidth
              size="md"
              ariaLabel="App access action"
              value={actionMode}
              onChange={setActionMode}
              options={[
                { value: 'enable', label: 'Enable Access' },
                { value: 'revoke', label: 'Revoke Access' },
              ]}
            />
          </div>

          {actionMode === 'enable' && appRoleOptions.length > 0 && (
            <FormSelectField
              label="App Role"
              placeholder=""
              options={appRoleOptions}
              value={effectiveAppRole}
              onChange={setSelectedAppRole}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} size="lg">
      <Dialog.Header showCloseButton>
        <Dialog.Title>Set Connected App Access</Dialog.Title>
        <Dialog.Description>
          Grant or revoke connected app access for specific members or entire volunteer roles.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-5">
        {bulkMutation.isError && (
          <AlertBanner
            variant="error"
            title="Unable to update app access"
            description={bulkMutation.error.message}
          />
        )}

        {dialogBodyContent}
      </Dialog.Body>

      <Dialog.Footer>
        <Button
          type="button"
          variant="outline"
          onClick={handleClose}
          disabled={bulkMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant={actionMode === 'revoke' ? 'destructive' : 'default'}
          disabled={
            bulkMutation.isPending ||
            apps.length === 0 ||
            targetUserIds.length === 0 ||
            isResolvingRoleMembers
          }
          onClick={handleApply}
        >
          {submitLabel}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
