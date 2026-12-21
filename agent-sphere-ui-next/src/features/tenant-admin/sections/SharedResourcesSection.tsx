import { useIntl } from '@umijs/max';
import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { CompletionsSection } from '@/features/completions/CompletionsSection';
import { CapabilitiesSection } from './CapabilitiesSection';
import {
  SHARED_RESOURCE_TAB,
  SHARED_RESOURCE_TAB_LABEL_KEYS,
  type SharedResourceTab,
} from '../tenantAdmin.constants';
import {
  isSharedResourceReadOnly,
  resolveSharedResourceTabs,
} from '../shared/sharedResourcesModel';
import { SharedModelsTab } from '../shared/components/SharedModelsTab';
import { SharedInstancesTab } from '../shared/components/SharedInstancesTab';
import '../shared/sharedResources.css';

interface SharedResourcesSectionProps {
  tab: SharedResourceTab;
  onTabChange: (tab: SharedResourceTab) => void;
}

export function SharedResourcesSection({
  tab,
  onTabChange,
}: SharedResourcesSectionProps) {
  const intl = useIntl();
  const { permissions } = useAuth();
  const orgContext = useCurrentOrgContext();
  const allowedTabs = resolveSharedResourceTabs(permissions, orgContext);
  const readOnly = isSharedResourceReadOnly(orgContext);
  const activeTab = allowedTabs.includes(tab) ? tab : allowedTabs[0];

  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      onTabChange(activeTab);
    }
  }, [activeTab, onTabChange, tab]);

  if (!allowedTabs.length || !activeTab) {
    return (
      <div className="empty-block">
        {intl.formatMessage({ id: 'tenantAdmin.shared.noPermission' })}
      </div>
    );
  }

  const renderTab = () => {
    switch (activeTab) {
      case SHARED_RESOURCE_TAB.MODELS:
        return <SharedModelsTab />;
      case SHARED_RESOURCE_TAB.INSTANCES:
        return <SharedInstancesTab />;
      case SHARED_RESOURCE_TAB.CAPABILITIES:
        return <CapabilitiesSection />;
      case SHARED_RESOURCE_TAB.COMPLETIONS:
        return <CompletionsSection />;
      default:
        return null;
    }
  };

  return (
    <>
      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'tenantAdmin.nav.sharedResources' })}
        </span>
        <div className="pill-tabs shared-resource-tab-bar">
          {allowedTabs.map((item) => (
            <button
              key={item}
              type="button"
              className={activeTab === item ? 'active' : ''}
              onClick={() => onTabChange(item)}
            >
              {intl.formatMessage({ id: SHARED_RESOURCE_TAB_LABEL_KEYS[item] })}
            </button>
          ))}
        </div>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: readOnly
            ? 'tenantAdmin.shared.inheritedDescription'
            : 'tenantAdmin.shared.description',
        })}
      </p>
      {readOnly ? (
        <div className="hint-banner tenant-admin-hint">
          <span>
            {intl.formatMessage({
              id: 'tenantAdmin.shared.inheritedHint',
            })}
          </span>
        </div>
      ) : null}
      {renderTab()}
    </>
  );
}
