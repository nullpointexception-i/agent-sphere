import {
  CloseOutlined,
  ClusterOutlined,
  GlobalOutlined,
  KeyOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Modal } from 'antd';
import type { ReactNode } from 'react';
import { AccountSettings } from './AccountSettings';
import { CapabilitiesSettings } from './CapabilitiesSettings';
import { DevicesSettings } from './DevicesSettings';
import { HubSettings } from './HubSettings';
import { ModelsSettings } from './ModelsSettings';

export type SettingsTab =
  'models' | 'capabilities' | 'hub' | 'devices' | 'account';

interface SettingsModalProps {
  open: boolean;
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  onClose: () => void;
}

const TABS: { key: SettingsTab; labelId: string; icon: ReactNode }[] = [
  { key: 'models', labelId: 'settings.models', icon: <SettingOutlined /> },
  {
    key: 'capabilities',
    labelId: 'settings.capabilities',
    icon: <KeyOutlined />,
  },
  { key: 'hub', labelId: 'settings.hub', icon: <ClusterOutlined /> },
  { key: 'devices', labelId: 'settings.devices', icon: <GlobalOutlined /> },
  { key: 'account', labelId: 'settings.account', icon: <UserOutlined /> },
];

export function SettingsModal({
  open,
  activeTab,
  onTabChange,
  onClose,
}: SettingsModalProps) {
  const intl = useIntl();
  const activeTabDef = TABS.find((tab) => tab.key === activeTab) || TABS[0];
  const renderContent = () => {
    if (activeTab === 'models') return <ModelsSettings />;
    if (activeTab === 'capabilities') return <CapabilitiesSettings />;
    if (activeTab === 'hub') return <HubSettings />;
    if (activeTab === 'devices') return <DevicesSettings />;
    return <AccountSettings onClose={onClose} />;
  };
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title={null}
      closable={false}
      width={1080}
      centered
      className="settings-modal"
      styles={{ body: { padding: 0 } }}
      destroyOnHidden
    >
      <div className="settings-shell">
        <div className="settings-head">
          <div className="settings-head-copy">
            <h3>
              {intl.formatMessage({ id: 'settings.title' })}
              <span className="settings-active-badge">
                {intl.formatMessage({ id: activeTabDef.labelId })}
              </span>
            </h3>
            <p>{intl.formatMessage({ id: 'settings.subtitle' })}</p>
          </div>
          <button
            type="button"
            className="settings-close"
            onClick={onClose}
            aria-label={intl.formatMessage({ id: 'common.close' })}
          >
            <CloseOutlined />
          </button>
        </div>
        <div className="settings-layout">
          <aside className="settings-nav">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={activeTab === tab.key ? 'active' : ''}
                onClick={() => onTabChange(tab.key)}
              >
                {tab.icon}
                <span>{intl.formatMessage({ id: tab.labelId })}</span>
              </button>
            ))}
          </aside>
          <div className="settings-content">{renderContent()}</div>
        </div>
      </div>
    </Modal>
  );
}
