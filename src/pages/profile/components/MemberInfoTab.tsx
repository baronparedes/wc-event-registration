import { BadgeCheck, Bell } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SectionCard } from '@/components/ui/SectionCard';
import { usePushSubscription } from '@/hooks/domain/notifications';
import { useUserCommitmentHistoryQuery } from '@/hooks/domain/services';
import type { AdminMember } from '@/lib/domain/members';
import { extractCivilStatusValues } from '@/lib/domain/members';
import { getLastCommitmentUpdatedAt } from '@/lib/domain/services';
import { formatDateOnly, formatDateTime } from '@/lib/infrastructure';

import { DGroupDisplay } from './DGroupDisplay';
import { SundayAvailabilityDisplay } from './SundayAvailabilityDisplay';

interface MemberInfoTabProps {
  member: AdminMember;
}

export function MemberInfoTab({ member }: MemberInfoTabProps) {
  const metadata = member.extra_metadata ?? {};
  const push = usePushSubscription();
  const { data: commitmentSnapshots } = useUserCommitmentHistoryQuery(member.id);
  const lastCommitmentUpdate = getLastCommitmentUpdatedAt(commitmentSnapshots);
  const { civilStatus, weddingAnniversaryDate } = extractCivilStatusValues(metadata);

  return (
    <div className="space-y-6">
      <SectionCard title="Personal Details">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-base md:grid-cols-4">
          {member.email && (
            <div className="col-span-2 min-w-0 md:col-span-1">
              <dt className="text-muted text-sm">Email</dt>
              <dd className="break-all font-medium text-text flex items-center gap-1.5">
                {member.email}
                {member.has_account && (
                  <BadgeCheck
                    className="h-4 w-4 shrink-0 text-[#178e9f]"
                    aria-label="Verified account"
                  />
                )}
              </dd>
            </div>
          )}
          {member.phone && (
            <div className="min-w-0">
              <dt className="text-muted text-sm">Phone</dt>
              <dd className="break-words font-medium text-text">{member.phone}</dd>
            </div>
          )}
          {member.date_of_birth && (
            <div className="min-w-0">
              <dt className="text-muted text-sm">Date of Birth</dt>
              <dd className="break-words font-medium text-text">
                {formatDateOnly(member.date_of_birth)}
              </dd>
            </div>
          )}
          {civilStatus && (
            <div className="min-w-0">
              <dt className="text-muted text-sm">Civil Status</dt>
              <dd className="break-words font-medium text-text">{civilStatus}</dd>
            </div>
          )}
          {weddingAnniversaryDate && (
            <div className="min-w-0">
              <dt className="text-muted text-sm">Wedding Anniversary</dt>
              <dd className="break-words font-medium text-text">
                {formatDateOnly(weddingAnniversaryDate)}
              </dd>
            </div>
          )}
        </dl>
      </SectionCard>

      <SectionCard
        title="Discipleship Group (DGroup)"
        subtitle="Discipleship group membership, leader contact details, and multiplication schedule."
      >
        <DGroupDisplay metadata={metadata} />
      </SectionCard>

      <SectionCard
        title="Sunday Availability"
        headerAction={
          <Badge
            variant="outline"
            title={lastCommitmentUpdate ? formatDateTime(lastCommitmentUpdate) : undefined}
          >
            {lastCommitmentUpdate
              ? `Last updated: ${formatDateOnly(lastCommitmentUpdate)}`
              : 'Never updated'}
          </Badge>
        }
      >
        <SundayAvailabilityDisplay metadata={metadata} />
      </SectionCard>

      {push.isSupported && (
        <SectionCard title="Push Notifications">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-text">Device Notifications</p>
                <p className="text-xs text-muted">
                  {push.isSubscribed
                    ? 'This device is currently registered to receive announcements and updates.'
                    : 'Enable web push to receive event updates and announcements directly on this device.'}
                </p>
              </div>
            </div>

            <Button
              variant={push.isSubscribed ? 'accent' : 'default'}
              onClick={async () => {
                try {
                  if (push.isSubscribed) {
                    await push.unsubscribeAsync();
                    toast.success('Unsubscribed this device from push notifications.');
                  } else {
                    await push.subscribeAsync();
                    toast.success('Successfully subscribed this device to push notifications!');
                  }
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : 'Failed to update push subscription',
                  );
                }
              }}
              disabled={push.isLoading}
            >
              {getPushToggleLabel(push.isLoading, push.isSubscribed)}
            </Button>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function getPushToggleLabel(isLoading: boolean, isSubscribed: boolean): string {
  if (isLoading) return 'Updating...';
  return isSubscribed ? 'Unsubscribe Device' : 'Subscribe Device';
}
