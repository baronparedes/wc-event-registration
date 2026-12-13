import { AdminSubNavLink } from '@/components/layout';
import { toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';

type MemberNavigationLinksProps = {
  memberId: string;
};

export function MemberNavigationLinks({ memberId }: MemberNavigationLinksProps) {
  const { can } = useAdminAuthQuery();
  const canReadForms = can('canReadAdminData');

  return (
    <>
      <AdminSubNavLink to={toRoute('adminMemberDetail', { id: memberId })}>
        Member Profile
      </AdminSubNavLink>
      <AdminSubNavLink to={toRoute('adminMemberServiceAttendance', { id: memberId })}>
        Service Attendance
      </AdminSubNavLink>
      <AdminSubNavLink to={toRoute('adminMemberEventHistory', { id: memberId })}>
        Event History
      </AdminSubNavLink>
      {canReadForms && (
        <AdminSubNavLink to={toRoute('adminMemberFormSubmissions', { id: memberId })}>
          Form Submissions
        </AdminSubNavLink>
      )}
    </>
  );
}
