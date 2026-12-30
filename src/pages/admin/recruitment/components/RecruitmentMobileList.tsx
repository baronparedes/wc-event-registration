import { Avatar, Badge, Button, ContactButtons } from '@/components/ui';
import {
  RECRUITMENT_STEPS,
  type RecruitmentApplication,
  type RecruitmentApplicationStatus,
} from '@/lib/domain/recruitment';

interface RecruitmentMobileListProps {
  applications: RecruitmentApplication[];
  onSelectApplication: (application: RecruitmentApplication) => void;
}

function getStatusBadgeVariant(
  status: RecruitmentApplicationStatus,
): 'default' | 'secondary' | 'accent' | 'destructive' {
  switch (status) {
    case 'active':
      return 'default';
    case 'deployed':
      return 'accent';
    case 'archived':
    case 'declined':
    case 'withdrawn':
      return 'destructive';
    case 'on_hold':
      return 'secondary';
  }
}

function getReactivationBadge(app: RecruitmentApplication) {
  if (app.application_type === 'reactivation_orientation') {
    return <Badge variant="accent">Reactivation · Orientation</Badge>;
  }
  if (app.application_type === 'reactivation_full') {
    return <Badge variant="secondary">Reactivation · Full</Badge>;
  }
  if (app.application_type === 'role_upgrade') {
    return <Badge variant="accent">Dual Role</Badge>;
  }
  return null;
}

function getEndorsementBadge(app: RecruitmentApplication) {
  if (app.application_type === 'reactivation_orientation') {
    return <Badge variant="outline">Not Required</Badge>;
  }
  if (app.dgroup_approval_status === 'approved') {
    return <Badge variant="default">Endorsed</Badge>;
  }
  if (app.dgroup_approval_status === 'rejected') {
    return <Badge variant="destructive">Not Endorsed</Badge>;
  }
  if (app.dgroup_approval_status === 'pending') {
    return <Badge variant="secondary">Pending</Badge>;
  }
  if (!app.dgroup_approval_id) {
    return <Badge variant="outline">Not Endorsed</Badge>;
  }
  return <Badge variant="secondary">Pending</Badge>;
}

export function RecruitmentMobileList({
  applications,
  onSelectApplication,
}: RecruitmentMobileListProps) {
  return (
    <div className="space-y-3">
      {applications.map((app) => {
        const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === app.current_step);
        const role = app.confirmed_role ?? app.desired_role;

        return (
          <article
            key={app.id}
            className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={app.full_name} avatarObjectKey={app.avatar_object_key} size="md" />
                <div className="min-w-0">
                  <h4 className="break-words text-sm font-bold text-text">
                    {app.full_name} {app.nickname ? `(${app.nickname})` : ''}
                  </h4>
                  {app.email && (
                    <a
                      href={`mailto:${app.email}`}
                      onClick={(e) => e.stopPropagation()}
                      className="block truncate text-xs text-muted hover:text-primary hover:underline"
                    >
                      {app.email}
                    </a>
                  )}
                  {app.phone && <p className="truncate text-xs text-muted">{app.phone}</p>}
                </div>
              </div>

              <Badge variant={getStatusBadgeVariant(app.status)} className="capitalize shrink-0">
                {app.status.replace('_', ' ')}
              </Badge>
            </div>

            {(app.phone || app.email) && (
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <ContactButtons
                  phone={app.phone || undefined}
                  email={app.email || undefined}
                  size="sm"
                  variant="icon"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {getReactivationBadge(app)}
              <Badge variant="outline">{role}</Badge>
              <Badge variant="secondary">
                Step {app.current_step}: {stepMeta?.shortLabel}
              </Badge>
              {getEndorsementBadge(app)}
              <span className="font-mono text-muted">
                Survey: {app.survey_score}/{app.survey_total}
              </span>
            </div>

            <div className="pt-2">
              <Button
                variant="primaryOutline"
                size="sm"
                className="w-full"
                onClick={() => onSelectApplication(app)}
              >
                Review Application
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
