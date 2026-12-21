import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  DashboardOutlined,
  KeyOutlined,
  SafetyOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { CompletionsSection } from '@/features/completions/CompletionsSection';
import { AppsSection } from './sections/AppsSection';
import { AuditSection } from './sections/AuditSection';
import { CapabilitiesSection } from './sections/CapabilitiesSection';
import { IdentityProvidersSection } from './sections/IdentityProvidersSection';
import { MembersSection } from './sections/MembersSection';
import { OrganizationsSection } from './sections/OrganizationsSection';
import { OverviewSection } from './sections/OverviewSection';
import { RolesSection } from './sections/RolesSection';
import {
  canAccessTenantAdminSection,
  TENANT_ADMIN_SECTION,
  TENANT_ADMIN_SECTIONS,
  type TenantAdminSection,
} from './tenantAdmin.constants';
import './tenantAdmin.css';

const SECTION_ICONS: Record<TenantAdminSection, ReactNode> = {
  [TENANT_ADMIN_SECTION.OVERVIEW]: <DashboardOutlined />,
  [TENANT_ADMIN_SECTION.ORGANIZATIONS]: <ApartmentOutlined />,
  [TENANT_ADMIN_SECTION.MEMBERS]: <TeamOutlined />,
  [TENANT_ADMIN_SECTION.ROLES]: <SafetyOutlined />,
  [TENANT_ADMIN_SECTION.CAPABILITIES]: <ApiOutlined />,
  [TENANT_ADMIN_SECTION.COMPLETIONS]: <ThunderboltOutlined />,
  [TENANT_ADMIN_SECTION.IDENTITY_PROVIDERS]: <KeyOutlined />,
  [TENANT_ADMIN_SECTION.APPS]: <AppstoreOutlined />,
  [TENANT_ADMIN_SECTION.AUDIT]: <AuditOutlined />,
};

function renderSection(section: TenantAdminSection) {
  switch (section) {
    case TENANT_ADMIN_SECTION.ORGANIZATIONS:
      return <OrganizationsSection />;
    case TENANT_ADMIN_SECTION.MEMBERS:
      return <MembersSection />;
    case TENANT_ADMIN_SECTION.ROLES:
      return <RolesSection />;
    case TENANT_ADMIN_SECTION.CAPABILITIES:
      return <CapabilitiesSection />;
    case TENANT_ADMIN_SECTION.COMPLETIONS:
      return <CompletionsSection />;
    case TENANT_ADMIN_SECTION.IDENTITY_PROVIDERS:
      return <IdentityProvidersSection />;
    case TENANT_ADMIN_SECTION.APPS:
      return <AppsSection />;
    case TENANT_ADMIN_SECTION.AUDIT:
      return <AuditSection />;
    default:
      return <OverviewSection />;
  }
}

export function TenantAdminPage() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const visibleSections = useMemo(
    () =>
      TENANT_ADMIN_SECTIONS.filter((section) =>
        canAccessTenantAdminSection(permissions, section),
      ),
    [permissions],
  );
  const [activeSection, setActiveSection] = useState<TenantAdminSection>(
    TENANT_ADMIN_SECTION.OVERVIEW,
  );

  useEffect(() => {
    if (!visibleSections.some((section) => section.key === activeSection)) {
      setActiveSection(
        visibleSections[0]?.key ?? TENANT_ADMIN_SECTION.OVERVIEW,
      );
    }
  }, [activeSection, visibleSections]);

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
              onClick={() => setActiveSection(section.key)}
            >
              {SECTION_ICONS[section.key]}
              <span>{intl.formatMessage({ id: section.labelId })}</span>
            </button>
          ))}
        </nav>
        <div className="admin-content">
          {visibleSections.length ? (
            renderSection(activeSection)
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
