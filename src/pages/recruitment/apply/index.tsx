import { useState } from 'react';

import { CheckCircle2 } from 'lucide-react';
import type { DefaultValues } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { AlertBanner, Button, Skeleton, WizardStep } from '@/components/ui';
import { ROUTE_PATHS, TIMING } from '@/config/constants';
import { useAdminMemberQuery } from '@/hooks/domain/members';
import {
  usePublicRecruitmentConfigQuery,
  useSubmitRecruitmentApplicationMutation,
} from '@/hooks/domain/recruitment';
import type { AdminMember } from '@/lib/domain/members';
import {
  RECRUITMENT_ROLES,
  type RecruitmentRole,
  type RecruitmentStep1Input,
  formatDualRoleWithPrayerCoach,
  hasPrayerCoachRole,
} from '@/lib/domain/recruitment';

import { ApplicantApplicationWizard } from './components/ApplicantApplicationWizard';
import { RecruitmentPreGateSection } from './components/RecruitmentPreGateSection';

function mapMemberToPrefillDefaults(
  member: AdminMember,
  mode: 'reactivation' | 'role_upgrade',
): Partial<DefaultValues<RecruitmentStep1Input>> {
  const metadata = member.extra_metadata ?? {};
  const roleParts = (member.role ?? '')
    .split(/[/,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const matchedRole = roleParts.find((part): part is RecruitmentRole =>
    (RECRUITMENT_ROLES as readonly string[]).includes(part),
  );

  const rawGender = String(metadata.gender ?? '')
    .trim()
    .toLowerCase();
  let gender: 'Male' | 'Female' | undefined;
  if (rawGender === 'female' || rawGender === 'f') {
    gender = 'Female';
  } else if (rawGender === 'male' || rawGender === 'm') {
    gender = 'Male';
  }

  return {
    first_name: member.first_name ?? '',
    last_name: member.last_name ?? '',
    nickname: member.nickname ?? '',
    email: member.email ?? '',
    phone: member.phone ?? '',
    date_of_birth: member.date_of_birth ?? '',
    gender,
    life_stage: member.category || '',
    desired_role: mode === 'role_upgrade' ? 'Prayer Coach' : matchedRole,
    personal_details: {
      occupation: metadata.occupation ?? '',
      wedding_anniversary: metadata.wedding_anniversary || null,
      company_name: metadata.company_name ?? '',
    },
    application_history: {
      is_first_time_applicant: false,
      previous_application_notes:
        mode === 'role_upgrade'
          ? `Dual-role Prayer Coach application for active ${member.role || 'Welcome Center'} member.`
          : 'Full reactivation application for returning Welcome Center member.',
    },
    dgroup_info: {
      is_constant_attendee: true,
      member_since: metadata.dgroup_member_since ?? '',
      leader_name: metadata.dgroup_leader ?? '',
      leader_email: metadata.dgroup_leader_email ?? '',
      leader_phone: metadata.dgroup_leader_contact ?? '',
      is_dgroup_leader: (metadata.dgroup_status ?? '').toLowerCase() === 'leader',
      leader_since: null,
      dgroup_member_count: null,
    },
  };
}

export function RecruitmentApplyPage() {
  const [searchParams] = useSearchParams();
  const reactivateMemberId = searchParams.get('reactivateMemberId')?.trim() || undefined;
  const upgradeMemberId = searchParams.get('upgradeMemberId')?.trim() || undefined;
  const targetMemberId = reactivateMemberId || upgradeMemberId;
  const [hasPassedGates, setHasPassedGates] = useState(false);
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const configQuery = usePublicRecruitmentConfigQuery(true);
  const targetMemberQuery = useAdminMemberQuery(targetMemberId, {
    includeInactive: Boolean(reactivateMemberId),
  });
  const submitApplication = useSubmitRecruitmentApplicationMutation();

  const reactivatingMember =
    reactivateMemberId && targetMemberQuery.data && !targetMemberQuery.data.is_active
      ? targetMemberQuery.data
      : null;

  const upgradingMember =
    !reactivateMemberId &&
    upgradeMemberId &&
    targetMemberQuery.data &&
    targetMemberQuery.data.is_active &&
    !hasPrayerCoachRole(targetMemberQuery.data.role)
      ? targetMemberQuery.data
      : null;

  const startNewApplication = () => {
    setSubmittedName(null);
    setHasPassedGates(false);
  };

  if (configQuery.isLoading || (Boolean(targetMemberId) && targetMemberQuery.isLoading)) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-80 w-full" />
      </section>
    );
  }

  if (configQuery.isError || !configQuery.data) {
    return (
      <section className="mx-auto max-w-5xl">
        <section
          role="alert"
          className="border border-danger/30 bg-surface p-5 text-sm text-danger"
        >
          {configQuery.error?.message || 'Recruitment application settings are unavailable.'}
        </section>
      </section>
    );
  }

  if (!configQuery.data.is_recruitment_open && !upgradingMember) {
    return (
      <section className="mx-auto max-w-5xl space-y-4">
        <h1 className="text-2xl font-semibold text-text">Applications are closed</h1>
        <p className="text-sm text-muted">
          Welcome Center recruitment is not accepting applications right now.
        </p>
        <Link className="text-sm font-semibold text-primary underline" to={ROUTE_PATHS.home}>
          Return to WelcomeHub
        </Link>
      </section>
    );
  }

  if (submittedName) {
    return (
      <section className="mx-auto max-w-5xl">
        <WizardStep
          title="Application submitted"
          subtitle={`Thank you, ${submittedName}. Your application has been received.`}
          countdownMs={TIMING.registrationWizardConfirmedResetMs}
          onCountdownTimeout={startNewApplication}
          countdownTimerMessage={(seconds) => `This kiosk will reset in ${seconds}s.`}
        >
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
              <p className="text-sm text-text">
                To check your progress, open{' '}
                <Link className="font-semibold text-primary underline" to={ROUTE_PATHS.recruitment}>
                  /recruitment
                </Link>{' '}
                on your own phone and sign in with Google using the email address you entered.
              </p>
            </div>
            <Button onClick={startNewApplication} size="lg" fullWidth>
              Start New Application
            </Button>
          </div>
        </WizardStep>
      </section>
    );
  }

  let initialValues: Partial<DefaultValues<RecruitmentStep1Input>> | undefined;
  if (reactivatingMember) {
    initialValues = mapMemberToPrefillDefaults(reactivatingMember, 'reactivation');
  } else if (upgradingMember) {
    initialValues = mapMemberToPrefillDefaults(upgradingMember, 'role_upgrade');
  }

  const prefillMember = reactivatingMember ?? upgradingMember;
  const showWizard = hasPassedGates || Boolean(upgradingMember);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      {reactivatingMember && (
        <AlertBanner
          variant="info"
          title="Member Reactivation Application"
          description={`Pre-filled from ${reactivatingMember.full_name}'s existing member profile. Please review all details, update any outdated fields, and complete the Biblical Survey and DGroup endorsement.`}
        />
      )}
      {upgradingMember && (
        <AlertBanner
          variant="info"
          title="Dual Role Application (Prayer Coach)"
          description={`Pre-filled from ${upgradingMember.full_name}'s active profile (${upgradingMember.role}). Target dual role: ${formatDualRoleWithPrayerCoach(upgradingMember.role)}. Please review all details and complete the Biblical Survey and DGroup endorsement.`}
        />
      )}
      {showWizard ? (
        <ApplicantApplicationWizard
          key={prefillMember?.id ?? 'new'}
          config={configQuery.data}
          isSubmitting={submitApplication.isPending}
          initialValues={initialValues}
          reactivatingUserId={reactivatingMember?.id ?? null}
          upgradingUserId={upgradingMember?.id ?? null}
          lockDesiredRole={Boolean(upgradingMember)}
          existingAvatarObjectKey={prefillMember?.avatar_object_key ?? null}
          existingAvatarName={prefillMember?.full_name}
          onBackToGates={() => setHasPassedGates(false)}
          onSubmit={(input) =>
            submitApplication.mutate(input, {
              onSuccess: () => {
                setSubmittedName(`${input.first_name} ${input.last_name}`);
                toast.success('Your Welcome Center application was submitted.');
              },
              onError: (error) =>
                toast.error(error.message || 'Unable to submit your application.'),
            })
          }
        />
      ) : (
        <RecruitmentPreGateSection onContinue={() => setHasPassedGates(true)} />
      )}
    </section>
  );
}

export default RecruitmentApplyPage;
