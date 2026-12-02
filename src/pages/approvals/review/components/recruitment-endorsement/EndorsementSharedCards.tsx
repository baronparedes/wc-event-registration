import { Avatar, Badge, SectionCard } from '@/components/ui';
import type { RecruitmentEndorsementReviewDetails } from '@/lib/domain/recruitment';

import { formatCreatedAt } from './constants';

export function RatingScaleLegend() {
  return (
    <div className="mb-4 rounded-xl border border-border bg-background p-3.5 text-xs text-muted">
      <div className="mb-2 font-semibold text-text">Rating Scale Legend (1 to 3):</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            1
          </span>
          <span className="font-medium text-text">Not Observed</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            2
          </span>
          <span className="font-medium text-text">Observed Some of the time</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            3
          </span>
          <span className="font-medium text-text">Observed Most of the time</span>
        </div>
      </div>
    </div>
  );
}

export function ApplicantProfileCard({
  details,
}: {
  details: RecruitmentEndorsementReviewDetails;
}) {
  return (
    <SectionCard title="Applicant Profile">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={details.full_name} avatarObjectKey={details.avatar_object_key} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-xl font-bold text-text">{details.full_name}</div>
          {details.nickname && (
            <div className="text-sm text-muted">Nickname: {details.nickname}</div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{details.desired_role}</Badge>
            <span className="text-xs text-muted">
              Applied {formatCreatedAt(details.created_at)}
            </span>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
