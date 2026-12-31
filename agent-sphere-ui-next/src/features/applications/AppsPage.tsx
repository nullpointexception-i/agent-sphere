import { history, useIntl, useLocation, useParams } from '@umijs/max';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/contexts/AuthContext';
import type { WorkspaceTabDescriptor } from '@/features/workspace';
import { DiscoverTab } from './DiscoverTab';
import { ManageAppsTab } from './ManageAppsTab';
import {
  AppsWorkspaceRoot,
  AppsWorkspaceShell,
  useAppsRouteTab,
} from './AppsWorkspace';
import {
  type AppsDetailTarget,
  appsDetailTargetFromTab,
  resolveAppsPageRouteTab,
} from './appsWorkspaceAdapter';

type AppsTab = 'discover' | 'manage';

function AppsIndexContent() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const [activeTab, setActiveTab] = useState<AppsTab>('discover');
  const canManage = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);

  return (
    <div className="page-surface">
      <PageHeader
        title={intl.formatMessage({ id: 'apps.title' })}
        description={intl.formatMessage({ id: 'apps.description' })}
        extra={
          canManage ? (
            <div className="pill-tabs">
              <button
                type="button"
                className={activeTab === 'discover' ? 'active' : ''}
                onClick={() => setActiveTab('discover')}
              >
                {intl.formatMessage({ id: 'apps.discover' })}
              </button>
              <button
                type="button"
                className={activeTab === 'manage' ? 'active' : ''}
                onClick={() => setActiveTab('manage')}
              >
                {intl.formatMessage({ id: 'apps.manage' })}
              </button>
            </div>
          ) : null
        }
      />
      {activeTab === 'discover' || !canManage ? (
        <DiscoverTab />
      ) : (
        <ManageAppsTab />
      )}
    </div>
  );
}

function AppsPageWorkspace({
  descriptor,
  target,
}: {
  descriptor?: WorkspaceTabDescriptor;
  target?: AppsDetailTarget;
}) {
  useAppsRouteTab(descriptor);
  return (
    <AppsWorkspaceShell
      routeDescriptor={descriptor}
      routeTarget={target}
      indexContent={<AppsIndexContent />}
    />
  );
}

export default function AppsPage() {
  const params = useParams<{ appKey?: string }>();
  const location = useLocation();
  const descriptor = useMemo(
    () => resolveAppsPageRouteTab(params.appKey, location.search),
    [params.appKey, location.search],
  );
  const target = useMemo(
    () => (descriptor ? appsDetailTargetFromTab(descriptor) : undefined),
    [descriptor],
  );

  return (
    <AppsWorkspaceRoot>
      <AppsPageWorkspace descriptor={descriptor} target={target} />
    </AppsWorkspaceRoot>
  );
}

export function openAppDetail(appKey: string) {
  history.push(ROUTES.APP_DETAIL(appKey));
}
