import {
  AppstoreOutlined,
  CloudServerOutlined,
  ClusterOutlined,
  DesktopOutlined,
  FileTextOutlined,
  GlobalOutlined,
  KeyOutlined,
  LogoutOutlined,
  MessageOutlined,
  RobotOutlined,
  SettingOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, setLocale, useIntl, useLocation } from '@umijs/max';
import { App as AntApp, Popover, Select } from 'antd';
import { type ReactNode, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  APP_LOCALE_LABEL_KEYS,
  APP_LOCALES,
  type AppLocale,
} from '@/constants/locale';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { TENANT_DEFAULT_NAME_IDS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { persistDesktopLocale } from '@/features/desktop/desktopLocale';
import { ServerSettingsModal } from '@/features/desktop/ServerSettingsModal';
import {
  SettingsModal,
  type SettingsTab,
} from '@/features/settings/SettingsModal';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { tenantApi } from '@/services/agentSphere/auth';
import { isSuperAdminUser } from '@/services/auth';
import { toErrorMessage } from '@/services/http';
import { localizedKnownText } from '@/utils/i18nDefaults';
import { isDesktop } from '@/utils/runtimeEnv';

const NAV_ICONS: Record<string, ReactNode> = {
  chat: <MessageOutlined />,
  collab: <TeamOutlined />,
  apps: <AppstoreOutlined />,
};

const NAV_ITEMS = [
  { key: 'chat', path: ROUTES.CHAT, labelId: 'nav.chat' },
  { key: 'apps', path: ROUTES.APPS, labelId: 'nav.apps' },
  { key: 'collab', path: ROUTES.COLLAB, labelId: 'nav.collab' },
];

const TENANT_ACTIVE_STATUS = 'ACTIVE';

const SETTINGS_ENTRIES: {
  key: SettingsTab;
  labelId: string;
  icon: ReactNode;
}[] = [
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

export function AppShell({ children }: { children: ReactNode }) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const location = useLocation();
  const { user, permissions, logout, switchTenant, switchingTenant } =
    useAuth();
  const orgContext = useCurrentOrgContext();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('models');
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const desktop = isDesktop();

  const tenantsQuery = useQuery({
    queryKey: ['my-tenants'],
    queryFn: () => tenantApi.mine(),
  });

  const openSettings = (tab: SettingsTab) => {
    setAvatarOpen(false);
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const handleTenantChange = async (tenantId: number) => {
    try {
      await switchTenant(tenantId);
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'account.tenantSwitchFailed' }),
        ),
      );
    }
  };

  const navigate = (path: string) => {
    setAvatarOpen(false);
    history.push(path);
  };

  const handleLocaleChange = (value: AppLocale) => {
    setLocale(value, false);
    void persistDesktopLocale(value).catch((error) => {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({
            id: 'desktop.settings.languageUpdateFailed',
          }),
        ),
      );
    });
  };

  const currentLocale =
    APP_LOCALES.find((locale) => locale === intl.locale) ?? APP_LOCALES[0];

  const canInstances = hasPermission(permissions, PERMISSIONS.INSTANCE_READ);
  const canDocuments = hasPermission(permissions, PERMISSIONS.DOCUMENT_READ);
  const canTasks = Boolean(user);
  const canWorkspace = canInstances || canDocuments || canTasks;
  const canTenantAdmin =
    !orgContext.isPlatform &&
    (hasPermission(permissions, PERMISSIONS.ADMIN_ORGANIZATION_READ) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_ORGANIZATION_UPDATE) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_USER_READ) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_READ) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_CREATE) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_UPDATE) ||
      hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_DELETE));
  const canPlatformAdmin =
    isSuperAdminUser(user) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_READ) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_CREATE) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_UPDATE) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_DELETE) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_IDENTITY_PROVIDER_READ) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_SETTINGS_READ) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_DICTIONARY_READ) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_PERMISSION_READ);

  const roleLabel = (user?.roles || [])[0] || '';
  const tenantName = (name?: string | null) =>
    localizedKnownText(intl, name, TENANT_DEFAULT_NAME_IDS);

  const avatarMenu = (
    <div className="avatar-menu">
      <div className="menu-head">
        <strong>{user?.displayName || user?.username || '-'}</strong>
        <span>
          {[roleLabel, tenantName(user?.currentTenantName)]
            .filter(Boolean)
            .join(' · ') || '-'}
        </span>
      </div>
      {canWorkspace ? (
        <>
          <div className="menu-section-label">
            {intl.formatMessage({ id: 'nav.workspaceSection' })}
          </div>
          {canInstances ? (
            <button
              type="button"
              className={`menu-item ${location.pathname.startsWith(ROUTES.INSTANCES) ? 'active' : ''}`}
              onClick={() => navigate(ROUTES.INSTANCES)}
            >
              <RobotOutlined />
              {intl.formatMessage({ id: 'nav.instances' })}
            </button>
          ) : null}
          {canDocuments ? (
            <button
              type="button"
              className={`menu-item ${location.pathname.startsWith(ROUTES.DOCUMENTS) ? 'active' : ''}`}
              onClick={() => navigate(ROUTES.DOCUMENTS)}
            >
              <FileTextOutlined />
              {intl.formatMessage({ id: 'nav.documents' })}
            </button>
          ) : null}
          {canTasks ? (
            <button
              type="button"
              className={`menu-item ${location.pathname.startsWith(ROUTES.TASKS) ? 'active' : ''}`}
              onClick={() => navigate(ROUTES.TASKS)}
            >
              <UnorderedListOutlined />
              {intl.formatMessage({ id: 'nav.tasks' })}
            </button>
          ) : null}
        </>
      ) : null}
      {canTenantAdmin || canPlatformAdmin ? (
        <>
          <div className="menu-section-label">
            {intl.formatMessage({ id: 'nav.adminSection' })}
          </div>
          {canTenantAdmin ? (
            <button
              type="button"
              className={`menu-item ${location.pathname.startsWith(ROUTES.TENANT_ADMIN) ? 'active' : ''}`}
              onClick={() => navigate(ROUTES.TENANT_ADMIN)}
            >
              <TeamOutlined />
              {intl.formatMessage({ id: 'nav.tenantAdmin' })}
            </button>
          ) : null}
          {canPlatformAdmin ? (
            <button
              type="button"
              className={`menu-item ${location.pathname.startsWith(ROUTES.PLATFORM_ADMIN) ? 'active' : ''}`}
              onClick={() => navigate(ROUTES.PLATFORM_ADMIN)}
            >
              <ClusterOutlined />
              {intl.formatMessage({ id: 'nav.platformAdmin' })}
            </button>
          ) : null}
        </>
      ) : null}
      {desktop ? (
        <>
          <div className="menu-section-label">
            {intl.formatMessage({ id: 'desktop.title' })}
          </div>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setAvatarOpen(false);
              setServerSettingsOpen(true);
            }}
          >
            <CloudServerOutlined />
            {intl.formatMessage({ id: 'desktop.menu.serverSettings' })}
          </button>
          <button
            type="button"
            className={`menu-item ${location.pathname.startsWith(ROUTES.DESKTOP_STATUS) ? 'active' : ''}`}
            onClick={() => navigate(ROUTES.DESKTOP_STATUS)}
          >
            <DesktopOutlined />
            {intl.formatMessage({ id: 'desktop.menu.deviceStatus' })}
          </button>
        </>
      ) : null}
      <div className="menu-section-label">
        {intl.formatMessage({ id: 'nav.settingsSection' })}
      </div>
      {SETTINGS_ENTRIES.map((entry) => (
        <button
          key={entry.key}
          type="button"
          className="menu-item"
          onClick={() => openSettings(entry.key)}
        >
          {entry.icon}
          {intl.formatMessage({ id: entry.labelId })}
        </button>
      ))}
      <div className="menu-divider" />
      <button
        type="button"
        className="menu-item danger"
        onClick={() => {
          setAvatarOpen(false);
          void logout();
        }}
      >
        <LogoutOutlined />
        {intl.formatMessage({ id: 'nav.signOut' })}
      </button>
    </div>
  );

  const memberships = (tenantsQuery.data || []) as Array<{
    tenantId: number;
    tenantName?: string;
    tenantStatus?: string;
    pathNames?: string[];
    isCurrent?: boolean;
  }>;
  const currentMembership =
    memberships.find((tenant) => tenant.tenantId === user?.currentTenantId) ||
    memberships.find((tenant) => tenant.isCurrent);
  const currentPathNames = currentMembership?.pathNames?.length
    ? currentMembership.pathNames
    : [
        tenantName(currentMembership?.tenantName ?? user?.currentTenantName),
      ].filter(Boolean);
  const currentPathLabel = currentPathNames.join(' / ');

  const tenantOptions = memberships.map((tenant) => ({
    value: tenant.tenantId,
    label: tenantName(tenant.tenantName),
    disabled: tenant.tenantStatus !== TENANT_ACTIVE_STATUS,
  }));
  const fallbackTenantOptions =
    user?.currentTenantId &&
    !tenantOptions.some((item: any) => item.value === user.currentTenantId)
      ? [
          {
            value: user.currentTenantId,
            label:
              tenantName(user.currentTenantName) ||
              String(user.currentTenantId),
          },
        ]
      : [];

  return (
    <div className="app-frame">
      <header className="topnav">
        <button
          type="button"
          className="brand"
          title={intl.formatMessage({ id: 'app.name' })}
          aria-label={intl.formatMessage({ id: 'app.name' })}
          onClick={() => history.push(ROUTES.CHAT)}
        >
          <BrandMark size={34} className="brand-mark" />
          <span className="brand-name">
            {intl.formatMessage({ id: 'app.name' })}
          </span>
        </button>
        <nav className="main-nav">
          {NAV_ITEMS.map((item) => {
            const active = location.pathname.startsWith(item.path);
            const label = intl.formatMessage({ id: item.labelId });
            return (
              <button
                key={item.key}
                type="button"
                className={`topnav-item ${active ? 'active' : ''}`}
                title={label}
                aria-label={label}
                onClick={() => history.push(item.path)}
              >
                {NAV_ICONS[item.key]}
                <span className="topnav-item-label">{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="top-right">
          <div
            className="tenant-context"
            title={currentPathLabel || intl.formatMessage({ id: 'nav.tenant' })}
          >
            <Select
              size="small"
              variant="borderless"
              className="tenant-switcher"
              value={user?.currentTenantId}
              loading={tenantsQuery.isLoading || switchingTenant}
              disabled={switchingTenant}
              placeholder={intl.formatMessage({ id: 'nav.tenant' })}
              aria-label={intl.formatMessage({ id: 'nav.tenant' })}
              popupMatchSelectWidth={false}
              onChange={(value) => void handleTenantChange(value)}
              options={[...tenantOptions, ...fallbackTenantOptions]}
            />
          </div>
          <Select
            size="small"
            variant="borderless"
            className="top-locale-select"
            popupMatchSelectWidth={false}
            value={currentLocale}
            aria-label={intl.formatMessage({ id: 'nav.language' })}
            onChange={handleLocaleChange}
            options={APP_LOCALES.map((locale) => ({
              value: locale,
              label: intl.formatMessage({ id: APP_LOCALE_LABEL_KEYS[locale] }),
            }))}
          />
          <div className="avatar-wrap">
            <Popover
              open={avatarOpen}
              onOpenChange={setAvatarOpen}
              trigger="click"
              placement="bottomRight"
              arrow={false}
              content={avatarMenu}
            >
              <button
                type="button"
                className="avatar-btn"
                aria-label={intl.formatMessage({ id: 'nav.accountMenu' })}
              >
                <UserAvatar
                  src={user?.avatar}
                  name={user?.displayName || user?.username}
                />
              </button>
            </Popover>
          </div>
        </div>
      </header>
      <main className="workspace-card">{children}</main>
      <SettingsModal
        open={settingsOpen}
        activeTab={settingsTab}
        onTabChange={setSettingsTab}
        onClose={() => setSettingsOpen(false)}
      />
      {desktop ? (
        <ServerSettingsModal
          open={serverSettingsOpen}
          onClose={() => setServerSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
