import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreOutlined,
  BookOutlined,
  DashboardOutlined,
  FileTextOutlined,
  GlobalOutlined,
  KeyOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { type ReactNode, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasPermission } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import {
  PLATFORM_ADMIN_NAV,
  PLATFORM_ADMIN_SECTIONS,
  type PlatformAdminSection,
} from './constants';
import './platform-admin.css';
import { AuditLogsSection } from './sections/AuditLogsSection';
import { DictionariesSection } from './sections/DictionariesSection';
import { IdentityProvidersSection } from './sections/IdentityProvidersSection';
import { OverviewSection } from './sections/OverviewSection';
import { PermissionsSection } from './sections/PermissionsSection';
import { PlatformHubsSection } from './sections/PlatformHubsSection';
import { RolesSection } from './sections/RolesSection';
import { SettingsSection } from './sections/SettingsSection';
import { SystemAppsSection } from './sections/SystemAppsSection';
import { TenantsSection } from './sections/TenantsSection';
import { UsersSection } from './sections/UsersSection';

const SECTION_ICONS: Record<PlatformAdminSection, ReactNode> = {
  [PLATFORM_ADMIN_SECTIONS.OVERVIEW]: <DashboardOutlined />,
  [PLATFORM_ADMIN_SECTIONS.TENANTS]: <ApartmentOutlined />,
  [PLATFORM_ADMIN_SECTIONS.USERS]: <UserOutlined />,
  [PLATFORM_ADMIN_SECTIONS.ROLES]: <TeamOutlined />,
  [PLATFORM_ADMIN_SECTIONS.PERMISSIONS]: <KeyOutlined />,
  [PLATFORM_ADMIN_SECTIONS.IDENTITY_PROVIDERS]: <GlobalOutlined />,
  [PLATFORM_ADMIN_SECTIONS.PLATFORM_HUBS]: <ApiOutlined />,
  [PLATFORM_ADMIN_SECTIONS.SYSTEM_APPS]: <AppstoreOutlined />,
  [PLATFORM_ADMIN_SECTIONS.SETTINGS]: <SettingOutlined />,
  [PLATFORM_ADMIN_SECTIONS.DICTIONARIES]: <BookOutlined />,
  [PLATFORM_ADMIN_SECTIONS.AUDIT]: <FileTextOutlined />,
};

function renderSection(section: PlatformAdminSection) {
  switch (section) {
    case PLATFORM_ADMIN_SECTIONS.TENANTS:
      return <TenantsSection />;
    case PLATFORM_ADMIN_SECTIONS.USERS:
      return <UsersSection />;
    case PLATFORM_ADMIN_SECTIONS.ROLES:
      return <RolesSection />;
    case PLATFORM_ADMIN_SECTIONS.PERMISSIONS:
      return <PermissionsSection />;
    case PLATFORM_ADMIN_SECTIONS.IDENTITY_PROVIDERS:
      return <IdentityProvidersSection />;
    case PLATFORM_ADMIN_SECTIONS.PLATFORM_HUBS:
      return <PlatformHubsSection />;
    case PLATFORM_ADMIN_SECTIONS.SYSTEM_APPS:
      return <SystemAppsSection />;
    case PLATFORM_ADMIN_SECTIONS.SETTINGS:
      return <SettingsSection />;
    case PLATFORM_ADMIN_SECTIONS.DICTIONARIES:
      return <DictionariesSection />;
    case PLATFORM_ADMIN_SECTIONS.AUDIT:
      return <AuditLogsSection />;
    default:
      return <OverviewSection />;
  }
}

export default function PlatformAdminPage() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const [selected, setSelected] = useState<PlatformAdminSection | null>(null);

  const visibleNav = useMemo(
    () =>
      PLATFORM_ADMIN_NAV.filter((item) =>
        hasPermission(permissions, item.permissions),
      ),
    [permissions],
  );
  const activeKey =
    selected && visibleNav.some((item) => item.key === selected)
      ? selected
      : visibleNav[0]?.key;
  const activeItem = visibleNav.find((item) => item.key === activeKey);

  return (
    <div className="page-surface">
      <PageHeader
        title={intl.formatMessage({ id: 'platformAdmin.title' })}
        description={intl.formatMessage({ id: 'platformAdmin.description' })}
      />
      {visibleNav.length && activeKey && activeItem ? (
        <div className="admin-layout">
          <aside className="admin-side">
            {visibleNav.map((item) => (
              <button
                key={item.key}
                type="button"
                className={activeKey === item.key ? 'active' : ''}
                onClick={() => setSelected(item.key)}
              >
                {SECTION_ICONS[item.key]}
                <span>{intl.formatMessage({ id: item.labelId })}</span>
              </button>
            ))}
          </aside>
          <div className="admin-content">
            <div className="section-title">
              <span>{intl.formatMessage({ id: activeItem.labelId })}</span>
            </div>
            <p className="platform-admin-section-desc">
              {intl.formatMessage({ id: activeItem.descId })}
            </p>
            {renderSection(activeKey)}
          </div>
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'platformAdmin.noAccess' })}
        </div>
      )}
    </div>
  );
}
