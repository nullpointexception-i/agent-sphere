import { useIntl } from '@umijs/max';
import { IdentityProviderManagement } from '@/features/identity-providers/IdentityProviderManagement';

export function IdentityProvidersSection() {
  const intl = useIntl();
  return (
    <>
      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'tenantAdmin.nav.identityProviders' })}
        </span>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: 'tenantAdmin.identityProviders.description',
        })}
      </p>
      <IdentityProviderManagement mode="enterprise" />
    </>
  );
}
