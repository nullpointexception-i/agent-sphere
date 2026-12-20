import { history, useIntl, useParams } from '@umijs/max';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { SYSTEM_PROJECTS_APP_KEY } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { AppDetailPage } from './AppDetailPage';
import { DiscoverTab } from './DiscoverTab';
import { ManageAppsTab } from './ManageAppsTab';
import { parsePositiveInt } from './model';

type AppsTab = 'discover' | 'manage';

function queryValue(location: { search?: string }, key: string): string {
  try {
    return new URLSearchParams(location.search || '').get(key)?.trim() || '';
  } catch {
    return '';
  }
}

export default function AppsPage() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const params = useParams<{ appKey?: string }>();
  const location = history.location;
  const [activeTab, setActiveTab] = useState<AppsTab>('discover');
  const canManage = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);

  const queryAppKey = queryValue(location, 'appKey');
  const projectId = parsePositiveInt(queryValue(location, 'projectId'));
  const requirementId = parsePositiveInt(queryValue(location, 'requirementId'));
  const appKey =
    params.appKey ||
    queryAppKey ||
    (projectId || requirementId ? SYSTEM_PROJECTS_APP_KEY : undefined);
  const appIdRaw = queryValue(location, 'appId');
  const appId = parsePositiveInt(appIdRaw);
  const sceneKey = queryValue(location, 'sceneKey') || undefined;
  const sceneId = parsePositiveInt(queryValue(location, 'sceneId'));

  if (appKey || appId) {
    return (
      <AppDetailPage
        appKey={appKey}
        appId={appId}
        sceneKey={sceneKey}
        sceneId={sceneId}
        projectId={projectId}
        requirementId={requirementId}
      />
    );
  }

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

export function openAppDetail(appKey: string) {
  history.push(ROUTES.APP_DETAIL(appKey));
}
