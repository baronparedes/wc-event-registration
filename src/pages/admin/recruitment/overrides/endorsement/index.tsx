import { useMemo } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserCheck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import { AlertBanner, Avatar, Badge, Button, Spinner } from '@/components/ui';
import { QUERY_KEYS, ROUTE_PATHS } from '@/config/constants';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useRecruitmentSettingsQuery,
} from '@/hooks/domain/recruitment';
import { OverrideEndorsementFormContent } from '@/pages/admin/recruitment/components/dialog/OverrideEndorsementDialog';
import type { EndorsementQuestion } from '@/pages/approvals/review/components/recruitment-endorsement/constants';

export function AdminRecruitmentEndorsementOverridePage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const detailQuery = useAdminRecruitmentApplicationDetailQuery(
    applicationId,
    Boolean(applicationId),
  );
  const settingsQuery = useRecruitmentSettingsQuery(true);

  const activeQuestions = useMemo<EndorsementQuestion[]>(() => {
    const raw = settingsQuery.data?.endorsement_questions ?? [];
    return raw
      .filter((question) => question.is_active !== false)
      .sort((left, right) => (left.display_order ?? 0) - (right.display_order ?? 0));
  }, [settingsQuery.data?.endorsement_questions]);

  const application = detailQuery.data?.application ?? null;
  const endorsement = detailQuery.data?.dgroup_endorsement ?? null;

  const isLoading = detailQuery.isLoading || settingsQuery.isLoading;
  const isError = detailQuery.isError || settingsQuery.isError;

  const isApproved =
    endorsement?.status === 'approved' || application?.dgroup_approval_status === 'approved';
  const isDeclined =
    endorsement?.status === 'rejected' || application?.dgroup_approval_status === 'rejected';
  const isNotRequired = application?.application_type === 'reactivation_orientation';
  const isBlocked =
    !application || isApproved || isDeclined || isNotRequired || application.status !== 'active';

  let blockedDescription =
    'Only active recruitment applications with a pending DGroup endorsement can be overridden.';
  if (isApproved) {
    blockedDescription = 'This applicant already has an approved DGroup endorsement.';
  } else if (isDeclined) {
    blockedDescription = 'This applicant’s DGroup endorsement has already been declined.';
  } else if (isNotRequired) {
    blockedDescription = 'DGroup endorsement is not required for orientation-only reactivation.';
  }

  const handleBack = () => {
    navigate(ROUTE_PATHS.adminRecruitmentOverrides);
  };

  const handleSuccess = () => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() }),
      ...(applicationId
        ? [
            queryClient.invalidateQueries({
              queryKey: QUERY_KEYS.adminRecruitmentApplication(applicationId),
            }),
          ]
        : []),
    ]);
    navigate(ROUTE_PATHS.adminRecruitmentOverrides);
  };

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        title="Override DGroup Endorsement"
        description={
          application
            ? `Complete the DGroup Leader endorsement questionnaire on behalf of the leader for ${application.full_name}.`
            : 'Complete the DGroup Leader endorsement questionnaire on behalf of the leader.'
        }
        actions={
          <Button type="button" variant="outline" onClick={handleBack} className="w-full sm:w-auto">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Back to Overrides
          </Button>
        }
        breadcrumbs={[
          { label: 'Recruitment', to: ROUTE_PATHS.adminRecruitment },
          { label: 'Overrides', to: ROUTE_PATHS.adminRecruitmentOverrides },
          { label: 'DGroup Endorsement' },
        ]}
      />

      <AdminBaseNavigation />

      <AdminPageShell.Content className="space-y-6">
        {isLoading && (
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        )}

        {!isLoading && isError && (
          <AlertBanner
            variant="error"
            title="Unable to Load Endorsement Override"
            description={
              detailQuery.error?.message ||
              settingsQuery.error?.message ||
              'Failed to load applicant details or active endorsement questions.'
            }
          />
        )}

        {!isLoading && !isError && !application && (
          <AlertBanner
            variant="error"
            title="Applicant Not Found"
            description="The requested recruitment application could not be found."
          />
        )}

        {!isLoading && !isError && application && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xs">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  name={application.full_name}
                  avatarObjectKey={application.avatar_object_key}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-text">{application.full_name}</p>
                  <p className="truncate text-xs text-muted">{application.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Leader: {application.dgroup_info.leader_name || 'Unassigned'}</span>
                {application.dgroup_info.leader_email && (
                  <span>({application.dgroup_info.leader_email})</span>
                )}
                <Badge variant="outline">
                  {application.confirmed_role ?? application.desired_role}
                </Badge>
              </div>
            </div>

            {isBlocked && (
              <AlertBanner
                variant="info"
                title="Endorsement Override Not Available"
                description={blockedDescription}
              />
            )}

            {!isBlocked && activeQuestions.length === 0 && (
              <AlertBanner
                variant="error"
                title="Endorsement Questionnaire Unavailable"
                description="No active DGroup endorsement questions are configured in Recruitment Settings."
              />
            )}

            {!isBlocked && activeQuestions.length > 0 && (
              <OverrideEndorsementFormContent
                key={`${application.dgroup_approval_id ?? application.id}-${activeQuestions.length}`}
                approvalId={application.dgroup_approval_id}
                applicationId={application.id}
                applicantName={application.full_name}
                leaderName={application.dgroup_info.leader_name}
                leaderEmail={application.dgroup_info.leader_email}
                questions={activeQuestions}
                onClose={handleBack}
                onSuccess={handleSuccess}
                layout="page"
              />
            )}
          </>
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
