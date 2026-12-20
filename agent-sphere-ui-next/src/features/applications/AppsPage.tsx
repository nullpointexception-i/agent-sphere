import { useIntl } from '@umijs/max';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { DiscoverTab } from './DiscoverTab';
import { ManageAppsTab } from './ManageAppsTab';

type AppsTab = 'discover' | 'manage';

export default function AppsPage() {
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
