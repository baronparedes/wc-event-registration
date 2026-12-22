import { Eye, UserCheck, Users } from 'lucide-react';

import { AlertBanner, Badge, ButtonGroup, FormSelectField } from '@/components/ui';

import type { PreviewRespondentMode } from './previewUtils';

type PreviewControlsBarProps = {
  entityLabel: 'form' | 'event';
  statusNotice: string;
  statusVariant?: 'info' | 'warning';
  canToggleAudience: boolean;
  audienceBadgeLabel: string;
  respondentMode: PreviewRespondentMode;
  onRespondentModeChange: (mode: PreviewRespondentMode) => void;
  showMemberRoleSelector?: boolean;
  memberRoleOptions?: string[];
  simulatedMemberRole?: string;
  onSimulatedMemberRoleChange?: (role: string) => void;
};

export function PreviewControlsBar({
  entityLabel,
  statusNotice,
  statusVariant = 'warning',
  canToggleAudience,
  audienceBadgeLabel,
  respondentMode,
  onRespondentModeChange,
  showMemberRoleSelector = false,
  memberRoleOptions = [],
  simulatedMemberRole = '',
  onSimulatedMemberRoleChange,
}: PreviewControlsBarProps) {
  const roleSelectOptions = [
    { value: '', label: 'Default (No specific role)' },
    ...memberRoleOptions.map((role) => ({ value: role, label: role })),
  ];

  return (
    <div className="space-y-4">
      <AlertBanner
        variant={statusVariant}
        icon={<Eye className="h-5 w-5" />}
        title={`Preview Mode — No ${entityLabel} data will be saved`}
        description={statusNotice}
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted">Previewing As</p>
          {canToggleAudience ? (
            <ButtonGroup
              value={respondentMode}
              onChange={onRespondentModeChange}
              ariaLabel="Preview respondent audience"
              size="sm"
              options={[
                {
                  value: 'member',
                  label: 'Members',
                  icon: <UserCheck className="h-3.5 w-3.5" />,
                },
                {
                  value: 'guest',
                  label: 'Guests / Public',
                  icon: <Users className="h-3.5 w-3.5" />,
                },
              ]}
            />
          ) : (
            <div className="pt-0.5">
              <Badge variant="outline">{audienceBadgeLabel}</Badge>
            </div>
          )}
        </div>

        {showMemberRoleSelector && respondentMode === 'member' && onSimulatedMemberRoleChange && (
          <div className="w-full sm:w-64">
            <FormSelectField
              id="preview-simulated-member-role"
              label="Simulated Member Role"
              value={simulatedMemberRole}
              onChange={onSimulatedMemberRoleChange}
              options={roleSelectOptions}
              placeholder=""
              helperText="Tests role-based option slot limits."
            />
          </div>
        )}
      </div>
    </div>
  );
}
