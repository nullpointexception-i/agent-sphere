import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  KeyOutlined,
  SafetyOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { history, useIntl, useLocation } from '@umijs/max';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { AppsSection } from './sections/AppsSection';
import { AuditSection } from './sections/AuditSection';
import { IdentityProvidersSection } from './sections/IdentityProvidersSection';
import { MembersSection } from './sections/MembersSection';
import { OrganizationsSection } from './sections/OrganizationsSection';
import { OverviewSection } from './sections/OverviewSection';
import { RolesSection } from './sections/RolesSection';
import { SharedResourcesSection } from './sections/SharedResourcesSection';
import {
  buildTenantAdminPath,
  canAccessSharedResources,
  parseTenantAdminQuery,
} from './shared/sharedResourcesModel';
import {
  canAccessTenantAdminSection,
  DEFAULT_SHARED_RESOURCE_TAB,
  TENANT_ADMIN_SECTION,
  TENANT_ADMIN_SECTIONS,
  type SharedResourceTab,
  type TenantAdminSection,
} from './tenantAdmin.constants';
import './tenantAdmin.css';

const SECTION_ICONS: Record<TenantAdminSection, ReactNode> = {
  [TENANT_ADMIN_SECTION.OVERVIEW]: <DashboardOutlined />,
  [TENANT_ADMIN_SECTION.ORGANIZATIONS]: <ApartmentOutlined />,
  [TENANT_ADMIN_SECTION.MEMBERS]: <TeamOutlined />,
  [TENANT_ADMIN_SECTION.ROLES]: <SafetyOutlined />,
  [TENANT_ADMIN_SECTION.SHARED_RESOURCES]: <DatabaseOutlined />,
  [TENANT_ADMIN_SECTION.IDENTITY_PROVIDERS]: <KeyOutlined />,
  [TENANT_ADMIN_SECTION.APPS]: <AppstoreOutlined />,
  [TENANT_ADMIN_SECTION.AUDIT]: <AuditOutlined />,
};

function searchOf(path: string): string {
  const index = path.indexOf('?');
  return index >= 0 ? path.slice(index) : '';
}

export function TenantAdminPage() {
  const intl = useIntl();
  const location = useLocation();
  const { permissions } = useAuth();
  const orgContext = useCurrentOrgContext();
  const visibleSections = useMemo(
    () =>
      TENANT_ADMIN_SECTIONS.filter((section) => {
        if (!canAccessTenantAdminSection(permissions, section)) return false;
        if (section.key === TENANT_ADMIN_SECTION.SHARED_RESOURCES) {
          return canAccessSharedResources(permissions, orgContext);
        }
        return true;
      }),
    [orgContext, permissions],
  );
  const [activeSection, setActiveSection] = useState<TenantAdminSection>(
    () =>
      parseTenantAdminQuery(location.search).section ??
      TENANT_ADMIN_SECTION.OVERVIEW,
  );
  const [activeSharedTab, setActiveSharedTab] =
    useState<SharedResourceTab>(
      () =>
        parseTenantAdminQuery(location.search).tab ??
        DEFAULT_SHARED_RESOURCE_TAB,
    );
  const lastAppliedSearchRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visibleSections.length) return;
    if (lastAppliedSearchRef.current === location.search) return;
    const parsed = parseTenantAdminQuery(location.search);
    const targetVisible = Boolean(
      parsed.section &&
        visibleSections.some((section) => section.key === parsed.section),
    );
    if (
      parsed.section === TENANT_ADMIN_SECTION.SHARED_RESOURCES &&
      !targetVisible &&
      orgContext.isLoading
    ) {
      return;
    }
    if (targetVisible && parsed.section) {
      setActiveSection(parsed.section);
    }
    if (parsed.tab) {
      setActiveSharedTab(parsed.tab);
    }
    lastAppliedSearchRef.current = location.search;
  }, [location.search, orgContext.isLoading, visibleSections]);

  useEffect(() => {
    if (!visibleSections.some((section) => section.key === activeSection)) {
      setActiveSection(
        visibleSections[0]?.key ?? TENANT_ADMIN_SECTION.OVERVIEW,
      );
    }
  }, [activeSection, visibleSections]);

  const selectSection = (section: TenantAdminSection) => {
    setActiveSection(section);
    const nextPath = buildTenantAdminPath(
      section,
      section === TENANT_ADMIN_SECTION.SHARED_RESOURCES
        ? activeSharedTab
        : undefined,
    );
    lastAppliedSearchRef.current = searchOf(nextPath);
    history.replace(nextPath);
  };

  const changeSharedTab = useCallback((tab: SharedResourceTab) => {
    setActiveSharedTab(tab);
    const nextPath = buildTenantAdminPath(
      TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab,
    );
    lastAppliedSearchRef.current = searchOf(nextPath);
    history.replace(nextPath);
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case TENANT_ADMIN_SECTION.ORGANIZATIONS:
        return <OrganizationsSection />;
      case TENANT_ADMIN_SECTION.MEMBERS:
        return <MembersSection />;
      case TENANT_ADMIN_SECTION.ROLES:
        return <RolesSection />;
      case TENANT_ADMIN_SECTION.SHARED_RESOURCES:
        return (
          <SharedResourcesSection
            tab={activeSharedTab}
            onTabChange={changeSharedTab}
          />
        );
      case TENANT_ADMIN_SECTION.IDENTITY_PROVIDERS:
        return <IdentityProvidersSection />;
      case TENANT_ADMIN_SECTION.APPS:
        return <AppsSection />;
      case TENANT_ADMIN_SECTION.AUDIT:
        return <AuditSection />;
      default:
        return <OverviewSection />;
    }
  };

  return (
    <div className="page-surface">
      <PageHeader
        title={intl.formatMessage({ id: 'tenantAdmin.title' })}
        description={intl.formatMessage({ id: 'tenantAdmin.description' })}
      />
      <div className="admin-layout">
        <nav
          className="admin-side"
          aria-label={intl.formatMessage({ id: 'tenantAdmin.title' })}
        >
          {visibleSections.map((section) => (
            <button
              key={section.key}
              type="button"
              className={activeSection === section.key ? 'active' : ''}
              onClick={() => selectSection(section.key)}
            >
              {SECTION_ICONS[section.key]}
              <span>{intl.formatMessage({ id: section.labelId })}</span>
            </button>
          ))}
        </nav>
        <div className="admin-content">
          {visibleSections.length ? (
            renderSection()
          ) : (
            <div className="empty-block">
              {intl.formatMessage({ id: 'tenantAdmin.state.noSections' })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
