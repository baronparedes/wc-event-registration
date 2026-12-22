import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { Check, Search, ShieldCheck, Users, X } from 'lucide-react';

import { Avatar, Badge, ButtonGroup, Spinner } from '@/components/ui';
import {
  useApproverCandidatesQuery,
  useApproverUsersQuery,
  useRbacRolesQuery,
} from '@/hooks/domain/auth';
import { useDebounceSearch, useDropdownPlacement } from '@/hooks/utils';
import {
  APPROVER_ROLE_CATEGORIES,
  type ApproverRoleCategory,
  type ApproverTargetType,
  getApproverRoleLabel,
} from '@/lib/domain/approvals';
import { type ApproverUserItem, getAdminRoleBadgeVariant } from '@/lib/domain/auth';

export interface ApproverSelectFieldProps {
  id?: string;
  value?: string; // approver_email
  selectedApproverName?: string;
  onChange: (approver: ApproverUserItem | null) => void;
  disabled?: boolean;
  disabledEmails?: string[];
  error?: string | null;
  label?: string;
  helperText?: string;
  required?: boolean;
  allowMemberCandidates?: boolean;
  allowRoleSelection?: boolean;
  approverType?: ApproverTargetType;
  onApproverTypeChange?: (type: ApproverTargetType) => void;
  selectedRole?: string;
  onRoleChange?: (role: string, label: string) => void;
  disabledRoles?: string[];
  roleError?: string | null;
}

const APPROVER_TYPE_OPTIONS: Array<{ value: ApproverTargetType; label: string }> = [
  { value: 'user', label: 'Specific User' },
  { value: 'role', label: 'Role (Any Holder)' },
];

export function ApproverSelectField({
  id: externalId,
  value,
  selectedApproverName,
  onChange,
  disabled = false,
  disabledEmails,
  error,
  label = 'Designated Approver',
  helperText,
  required = true,
  allowMemberCandidates = false,
  allowRoleSelection = false,
  approverType = 'user',
  onApproverTypeChange,
  selectedRole = '',
  onRoleChange,
  disabledRoles,
  roleError,
}: ApproverSelectFieldProps) {
  const generatedId = useId();
  const inputId = externalId || generatedId;

  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useDebounceSearch({ delayMs: 250 });
  const [roleSearchTerm, setRoleSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedApproverCache, setSelectedApproverCache] = useState<ApproverUserItem | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const isRoleMode = allowRoleSelection && approverType === 'role';

  const adminUsersQuery = useApproverUsersQuery(!allowMemberCandidates && !isRoleMode);
  const candidatesQuery = useApproverCandidatesQuery(
    debouncedSearchTerm,
    allowMemberCandidates && !isRoleMode,
    50,
  );
  const rbacRolesQuery = useRbacRolesQuery(allowRoleSelection);

  const isLoading = allowMemberCandidates ? candidatesQuery.isLoading : adminUsersQuery.isLoading;
  const isFetching = allowMemberCandidates
    ? candidatesQuery.isFetching
    : adminUsersQuery.isFetching;
  const isError = allowMemberCandidates ? candidatesQuery.isError : adminUsersQuery.isError;

  const approvers: ApproverUserItem[] = useMemo(() => {
    if (allowMemberCandidates) {
      return (candidatesQuery.data ?? []).map((c) => ({
        auth_user_id: c.auth_user_id ?? '',
        email: c.email,
        name: c.name,
        role: c.role,
        avatar_object_key: c.avatar_object_key,
      }));
    }
    return adminUsersQuery.data ?? [];
  }, [allowMemberCandidates, candidatesQuery.data, adminUsersQuery.data]);

  const normalizedDisabledEmails = useMemo(() => {
    return (disabledEmails ?? []).map((e) => e.trim().toLowerCase());
  }, [disabledEmails]);

  const normalizedDisabledRoles = useMemo(() => {
    return (disabledRoles ?? []).map((r) => r.trim().toLowerCase());
  }, [disabledRoles]);

  const filteredApprovers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return approvers;
    return approvers.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q),
    );
  }, [approvers, searchTerm]);

  const roleCategories = useMemo<ApproverRoleCategory[]>(() => {
    const rbacRoles = rbacRolesQuery.data;
    if (rbacRoles && rbacRoles.length > 0) {
      return [
        {
          title: 'Auth / Admin Roles',
          items: rbacRoles.map((role) => ({
            value: role.key,
            label: role.label,
            category: 'auth' as const,
          })),
        },
        ...APPROVER_ROLE_CATEGORIES.slice(1),
      ];
    }
    return APPROVER_ROLE_CATEGORIES;
  }, [rbacRolesQuery.data]);

  const filteredRoleCategories = useMemo(() => {
    const q = roleSearchTerm.trim().toLowerCase();
    if (!q) return roleCategories;
    return roleCategories
      .map((category) => ({
        ...category,
        items: category.items.filter(
          (item) => item.label.toLowerCase().includes(q) || item.value.toLowerCase().includes(q),
        ),
      }))
      .filter((category) => category.items.length > 0);
  }, [roleCategories, roleSearchTerm]);

  const totalFilteredRoles = filteredRoleCategories.reduce((sum, cat) => sum + cat.items.length, 0);

  const { containerRef, opensUpward, prepareOpenDirection, maxMenuHeight } = useDropdownPlacement({
    isOpen,
    optionCount: isRoleMode ? totalFilteredRoles + 2 : filteredApprovers.length || 5,
    includesPlaceholder: true,
  });

  const effectiveSelectedApprover = useMemo(() => {
    if (!value) return null;
    if (
      selectedApproverCache &&
      selectedApproverCache.email.toLowerCase() === value.toLowerCase()
    ) {
      return selectedApproverCache;
    }
    const found = approvers.find((a) => a.email.toLowerCase() === value.toLowerCase());
    if (found) return found;
    if (selectedApproverName) {
      return {
        auth_user_id: '',
        email: value,
        name: selectedApproverName,
        role: 'Member',
        avatar_object_key: null,
      };
    }
    return null;
  }, [value, selectedApproverCache, approvers, selectedApproverName]);

  // Click outside to close dropdown
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [containerRef, isOpen]);

  function handleSelectApprover(approver: ApproverUserItem) {
    if (normalizedDisabledEmails.includes(approver.email.toLowerCase())) {
      return;
    }
    setSelectedApproverCache(approver);
    onChange(approver);
    setSearchTerm('');
    setIsOpen(false);
  }

  function handleClear() {
    setSelectedApproverCache(null);
    onChange(null);
    setSearchTerm('');
    setIsOpen(false);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }

  function handleSelectRole(roleValue: string, roleLabel: string) {
    if (normalizedDisabledRoles.includes(roleValue.toLowerCase())) {
      return;
    }
    onRoleChange?.(roleValue, roleLabel);
    setRoleSearchTerm('');
    setIsOpen(false);
  }

  function handleClearRole() {
    onRoleChange?.('', '');
    setRoleSearchTerm('');
    setIsOpen(false);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }

  function handleTypeSwitch(nextType: ApproverTargetType) {
    if (disabled || nextType === approverType) return;
    setIsOpen(false);
    setSearchTerm('');
    setRoleSearchTerm('');
    onApproverTypeChange?.(nextType);
  }

  const flatFilteredRoles = filteredRoleCategories.flatMap((category) => category.items);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        prepareOpenDirection();
        setIsOpen(true);
      }
      return;
    }

    if (isRoleMode) {
      if (e.key === 'ArrowDown' && flatFilteredRoles.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1 < flatFilteredRoles.length ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp' && flatFilteredRoles.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : flatFilteredRoles.length - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = flatFilteredRoles[selectedIndex];
        if (target && !normalizedDisabledRoles.includes(target.value.toLowerCase())) {
          handleSelectRole(target.value, target.label);
        }
      } else if (e.key === 'Escape') {
        setIsOpen(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 < filteredApprovers.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : filteredApprovers.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredApprovers[selectedIndex];
      if (target && !normalizedDisabledEmails.includes(target.email.toLowerCase())) {
        handleSelectApprover(target);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  }

  function getRoleBadgeVariant(role: string) {
    return getAdminRoleBadgeVariant(role);
  }

  function formatRoleLabel(role: string): string {
    const normalized = role.trim().toLowerCase();
    const dynamicMatch = roleCategories
      .flatMap((category) => category.items)
      .find((item) => item.value.toLowerCase() === normalized);
    if (dynamicMatch) {
      return dynamicMatch.label;
    }
    const label = getApproverRoleLabel(role);
    if (label !== role.trim()) {
      return label;
    }
    return role.includes(' ') ? role : role.toUpperCase();
  }

  const effectiveHelperText =
    helperText ??
    (isRoleMode
      ? 'Everyone holding this role will be emailed a review link. Any one person with this role can approve or decline.'
      : 'Select an administrator or registered member who will receive submission alerts and review requests.');

  const activeError = isRoleMode ? roleError : error;

  return (
    <div className="space-y-2.5" ref={containerRef}>
      {allowRoleSelection && onApproverTypeChange && (
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">Approval Target Type</span>
          <ButtonGroup
            options={APPROVER_TYPE_OPTIONS}
            value={approverType}
            onChange={handleTypeSwitch}
            disabled={disabled}
            size="sm"
          />
        </div>
      )}

      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="block text-sm font-medium text-text">
          {isRoleMode ? 'Designated Approver Role' : label}{' '}
          {required && <span className="text-danger">*</span>}
        </label>
        {!isRoleMode && (isLoading || isFetching) && (
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Spinner size="sm" className="h-3 w-3" />
            <span>Loading approvers...</span>
          </span>
        )}
      </div>

      {isRoleMode && selectedRole && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-3 shadow-xs transition-all">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-text">
                  {formatRoleLabel(selectedRole)}
                </p>
                <Badge variant="secondary">Role</Badge>
              </div>
              <p className="truncate text-xs text-muted">Any user holding this role can decide</p>
            </div>
          </div>

          {!disabled && (
            <button
              type="button"
              aria-label="Remove designated approver role"
              onClick={handleClearRole}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-primary/10 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {isRoleMode && !selectedRole && (
        <div className="relative">
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 flex items-center text-muted">
              <Search className="h-4 w-4" />
            </span>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              role="combobox"
              aria-expanded={isOpen}
              aria-controls={`${inputId}-role-listbox`}
              aria-autocomplete="list"
              value={roleSearchTerm}
              disabled={disabled}
              placeholder="Search role (e.g. SLOD, Prayer Coach, OIC)..."
              onFocus={() => {
                prepareOpenDirection();
                setIsOpen(true);
              }}
              onClick={() => {
                prepareOpenDirection();
                setIsOpen(true);
              }}
              onChange={(e) => {
                setRoleSearchTerm(e.target.value);
                prepareOpenDirection();
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              className={`w-full rounded-xl border bg-background pl-10 pr-4 py-2.5 text-sm text-text placeholder:text-muted/60 transition focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${
                activeError
                  ? 'border-danger focus:border-danger'
                  : 'border-border focus:border-primary'
              }`}
            />
          </div>

          {isOpen && (
            <div
              id={`${inputId}-role-listbox`}
              role="listbox"
              aria-label="Approver role options"
              style={{ maxHeight: maxMenuHeight ? `${maxMenuHeight}px` : undefined }}
              className={`absolute left-0 right-0 z-30 max-h-64 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg ${
                opensUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
              }`}
            >
              {filteredRoleCategories.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted">
                  No roles found matching &quot;{roleSearchTerm}&quot;.
                </div>
              ) : (
                filteredRoleCategories.map((category) => (
                  <div key={category.title} className="py-1">
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted bg-background/60">
                      {category.title}
                    </div>
                    {category.items.map((item) => {
                      const isAlreadyAssigned = normalizedDisabledRoles.includes(
                        item.value.toLowerCase(),
                      );
                      return (
                        <div
                          key={item.value}
                          role="option"
                          aria-selected={false}
                          aria-disabled={isAlreadyAssigned}
                          onClick={() => {
                            if (!isAlreadyAssigned) {
                              handleSelectRole(item.value, item.label);
                            }
                          }}
                          className={`flex items-center justify-between gap-2 px-3.5 py-2 text-sm transition-colors ${
                            isAlreadyAssigned
                              ? 'opacity-50 cursor-not-allowed bg-background/50 text-muted'
                              : 'cursor-pointer hover:bg-primary/10 text-text'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Users className="h-3.5 w-3.5 text-muted shrink-0" />
                            <span className="truncate font-medium">{item.label}</span>
                          </div>
                          {isAlreadyAssigned && (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted border-border shrink-0"
                            >
                              Already Assigned
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {!isRoleMode && effectiveSelectedApprover && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-3 shadow-xs transition-all">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              avatarObjectKey={effectiveSelectedApprover.avatar_object_key}
              name={effectiveSelectedApprover.name}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-text">
                  {effectiveSelectedApprover.name}
                </p>
                <Badge variant={getRoleBadgeVariant(effectiveSelectedApprover.role)}>
                  {formatRoleLabel(effectiveSelectedApprover.role)}
                </Badge>
              </div>
              <p className="truncate text-xs text-muted">{effectiveSelectedApprover.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1 text-xs text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Active Reviewer</span>
            </div>
            {!disabled && (
              <button
                type="button"
                aria-label="Remove designated approver"
                onClick={handleClear}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-primary/10 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {!isRoleMode && !effectiveSelectedApprover && (
        <div className="relative">
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 flex items-center text-muted">
              <Search className="h-4 w-4" />
            </span>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              role="combobox"
              aria-expanded={isOpen}
              aria-controls={`${inputId}-listbox`}
              aria-autocomplete="list"
              value={searchTerm}
              disabled={disabled || (isLoading && !allowMemberCandidates)}
              placeholder="Search approver by name or email..."
              onFocus={() => {
                prepareOpenDirection();
                setIsOpen(true);
              }}
              onClick={() => {
                prepareOpenDirection();
                setIsOpen(true);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                prepareOpenDirection();
                setIsOpen(true);
                setSelectedIndex(0);
              }}
              onKeyDown={handleKeyDown}
              className={`w-full rounded-xl border bg-background pl-10 pr-4 py-2.5 text-sm text-text placeholder:text-muted/60 transition focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${
                activeError
                  ? 'border-danger focus:border-danger'
                  : 'border-border focus:border-primary'
              }`}
            />
          </div>

          {isOpen && (
            <div
              id={`${inputId}-listbox`}
              role="listbox"
              aria-label="Approver search results"
              style={{ maxHeight: maxMenuHeight ? `${maxMenuHeight}px` : undefined }}
              className={`absolute left-0 right-0 z-30 max-h-60 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg divide-y divide-border/20 ${
                opensUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
              }`}
            >
              <div className="px-3 py-1.5 text-[11px] font-medium text-muted uppercase tracking-wider bg-background/50 flex items-center justify-between">
                <span>Select Approver</span>
                <span className="text-[10px] lowercase text-muted/80">
                  ↑↓ to navigate · ↵ to select
                </span>
              </div>

              {filteredApprovers.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted">
                  {(() => {
                    if (isLoading || isFetching) {
                      return 'Loading approvers...';
                    }
                    if (searchTerm) {
                      return `No approvers found matching "${searchTerm}".`;
                    }
                    return 'No approvers available.';
                  })()}
                </div>
              ) : (
                filteredApprovers.map((approver, index) => {
                  const isSelected = index === selectedIndex;
                  const isAlreadyAssigned = normalizedDisabledEmails.includes(
                    approver.email.toLowerCase(),
                  );
                  let optionRowClass = 'hover:bg-background cursor-pointer';
                  let optionNameClass = 'font-medium text-text';
                  if (isAlreadyAssigned) {
                    optionRowClass = 'opacity-50 cursor-not-allowed bg-background/50';
                    optionNameClass = 'text-muted';
                  } else if (isSelected) {
                    optionRowClass = 'bg-primary/10 cursor-pointer';
                    optionNameClass = 'font-semibold text-primary';
                  }
                  return (
                    <div
                      key={approver.auth_user_id || approver.email.toLowerCase()}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={isAlreadyAssigned}
                      onClick={() => {
                        if (!isAlreadyAssigned) {
                          handleSelectApprover(approver);
                        }
                      }}
                      onMouseEnter={() => {
                        if (!isAlreadyAssigned) {
                          setSelectedIndex(index);
                        }
                      }}
                      className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${optionRowClass}`}
                    >
                      <Avatar
                        avatarObjectKey={approver.avatar_object_key}
                        name={approver.name}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm leading-tight truncate ${optionNameClass}`}>
                            {approver.name}
                          </p>
                          <Badge variant={getRoleBadgeVariant(approver.role)}>
                            {formatRoleLabel(approver.role)}
                          </Badge>
                          {isAlreadyAssigned && (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted border-border"
                            >
                              Already Assigned
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted truncate">{approver.email}</p>
                      </div>

                      {isSelected && !isAlreadyAssigned && (
                        <Check className="h-4 w-4 text-primary shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {effectiveHelperText && (
        <p className="text-xs text-muted leading-relaxed">{effectiveHelperText}</p>
      )}
      {activeError && <p className="text-xs text-danger">{activeError}</p>}
      {!isRoleMode && isError && (
        <p className="text-xs text-danger">Failed to load approvers. Please refresh the page.</p>
      )}
    </div>
  );
}
