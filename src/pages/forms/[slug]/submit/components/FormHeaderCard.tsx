import { Users } from 'lucide-react';

import { Badge } from '@/components/ui/Badge';
import { CollapsibleSectionCard } from '@/components/ui/CollapsibleSectionCard';
import { MarkdownRenderer } from '@/components/ui/MarkdownRenderer';
import { Skeleton } from '@/components/ui/Skeleton';
import { type AdminForm, getFormSubmissionAvailability } from '@/lib/domain/forms';
import { formatDateTime } from '@/lib/infrastructure';

type FormHeaderCardProps = {
  form: AdminForm | null | undefined;
  isLoading: boolean;
  isError: boolean;
  defaultExpanded?: boolean;
};

export function FormHeaderCard({
  form,
  isLoading,
  isError,
  defaultExpanded = true,
}: FormHeaderCardProps) {
  const title = form?.title ?? 'Form Submission';
  const availability = getFormSubmissionAvailability(form);
  const isOpen = availability.status === 'open';
  let statusBadgeLabel = 'Closed';
  let statusBadgeVariant: 'default' | 'secondary' | 'outline' = 'outline';
  if (isOpen) {
    statusBadgeLabel = 'Open';
    statusBadgeVariant = 'default';
  } else if (availability.reason === 'not_open_yet') {
    statusBadgeLabel = 'Upcoming';
    statusBadgeVariant = 'secondary';
  }
  const hasSubmissionWindow = Boolean(form?.submission_opens_at || form?.submission_closes_at);

  let audienceLabel = 'Public';
  if (form?.audience === 'members') {
    audienceLabel = 'Members Only';
  } else if (form?.audience === 'signed_in_members') {
    audienceLabel = 'Signed-in Members Only';
  } else if (form?.audience === 'members_and_public') {
    audienceLabel = 'Open to Guests';
  }

  const titleContent = form ? (
    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="min-w-0 flex-1 break-words font-heading text-lg font-semibold text-text sm:text-xl">
        {title}
      </span>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
        {form.audience === 'members_and_public' && (
          <Badge icon={<Users className="h-3.5 w-3.5" />} variant="outline">
            {audienceLabel}
          </Badge>
        )}
        {form.audience !== 'members_and_public' && <Badge variant="outline">{audienceLabel}</Badge>}
        <Badge variant={statusBadgeVariant}>{statusBadgeLabel}</Badge>
      </div>
    </div>
  ) : (
    title
  );

  return (
    <CollapsibleSectionCard
      defaultExpanded={defaultExpanded}
      collapseLabel="Collapse form details"
      expandLabel="Expand form details"
      title={titleContent}
      subtitle={
        !form && (
          <span className="text-xs font-semibold uppercase tracking-wide text-secondary">
            Form Submission
          </span>
        )
      }
      wrapperClassName="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-sm"
    >
      {isLoading && (
        <div className="mt-4 space-y-3" aria-hidden="true">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      )}

      {isError && <p className="mt-2 text-sm text-danger">Failed to load form details.</p>}

      {form?.description && (
        <div className="mt-3">
          <MarkdownRenderer content={form.description} />
        </div>
      )}

      {hasSubmissionWindow && form && (
        <div className="mt-4 space-y-1 border-t border-border pt-3 text-sm text-muted">
          {form.submission_opens_at && (
            <p>
              Submission opens:{' '}
              <span className="font-medium text-text">
                {formatDateTime(form.submission_opens_at)}
              </span>
            </p>
          )}
          {form.submission_closes_at && (
            <p>
              Submission closes:{' '}
              <span className="font-medium text-text">
                {formatDateTime(form.submission_closes_at)}
              </span>
            </p>
          )}
        </div>
      )}
    </CollapsibleSectionCard>
  );
}
