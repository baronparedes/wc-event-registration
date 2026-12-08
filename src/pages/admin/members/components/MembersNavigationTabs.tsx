import { useLocation, useNavigate } from 'react-router-dom';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';

export function MembersNavigationTabs() {
  const location = useLocation();
  const navigate = useNavigate();

  let activeTab: string = ROUTE_PATHS.adminMembers;
  if (location.pathname.startsWith(ROUTE_PATHS.adminMembersDashboard)) {
    activeTab = ROUTE_PATHS.adminMembersDashboard;
  } else if (location.pathname.startsWith(ROUTE_PATHS.adminMembersExcuses)) {
    activeTab = ROUTE_PATHS.adminMembersExcuses;
  }

  return (
    <Tabs value={activeTab} onValueChange={(path) => navigate(path)} className="print:hidden">
      <TabsList>
        <TabsTrigger value={ROUTE_PATHS.adminMembers}>Directory</TabsTrigger>
        <TabsTrigger value={ROUTE_PATHS.adminMembersDashboard}>Dashboard</TabsTrigger>
        <TabsTrigger value={ROUTE_PATHS.adminMembersExcuses}>Excuses &amp; Leaves</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
