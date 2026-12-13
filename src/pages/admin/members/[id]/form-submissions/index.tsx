import { useNavigate, useParams } from 'react-router-dom';

import { AdminPageShell } from '@/components/layout';
import { ROUTE_PATHS, UI_MESSAGES, toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useAdminMemberQuery } from '@/hooks/domain/members';
import { MemberNavigationLinks } from '@/pages/admin/members/components/MemberNavigationLinks';
import { MemberOverviewCard } from '@/pages/admin/members/components/MemberOverviewCard';
import { FormSubmissionsTab } from '@/pages/profile/components/FormSubmissionsTab';

export function AdminMemberFormSubmissionsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can } = useAdminAuthQuery();

  const memberQuery = useAdminMemberQuery(id, { includeInactive: true });
  const canReadForms = can('canReadAdminData');

  if (!id) {
    return (
      <AdminPageShell>
        <AdminPageShell.Header title="Form Submissions" />
        <AdminPageShell.Content>
          <p className="text-sm text-danger">Member ID is missing.</p>
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  if (memberQuery.isLoading) {
    return (
      <AdminPageShell>
        <AdminPageShell.Content isLoading={true} loadingMessage={UI_MESSAGES.loading.member}>
          {null}
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  if (memberQuery.isError || !memberQuery.data) {
    return (
      <AdminPageShell>
        <AdminPageShell.Header title="Form Submissions" />
        <AdminPageShell.Content>
          <p className="text-sm text-danger">{UI_MESSAGES.errors.memberNotFound}</p>
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  const member = memberQuery.data;

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Members', to: ROUTE_PATHS.adminMembers },
          { label: member.full_name, to: toRoute('adminMemberDetail', { id }) },
          { label: 'Form Submissions' },
        ]}
        navLinks={<MemberNavigationLinks memberId={id} />}
        title="Form Submissions"
        description="Member's submitted forms and review status."
      />

      <AdminPageShell.Content>
        <div className="space-y-6">
          <MemberOverviewCard member={member} />
          <FormSubmissionsTab
            memberId={member.id}
            isAdminView={true}
            onOpenFormSubmissions={
              canReadForms
                ? (formId) => navigate(toRoute('adminFormSubmissions', { id: formId }))
                : undefined
            }
          />
        </div>
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
