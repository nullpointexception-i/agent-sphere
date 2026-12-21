import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import {
  COUNT_ONLY_PAGE_SIZE,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
} from '../constants';

interface OverviewCard {
  key: string;
  labelId: string;
  hintId: string;
  loading: boolean;
  error: boolean;
  value?: number;
}

export function OverviewSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const tenantId = useTenantId();

  const canTenants = hasPermission(permissions, [
    PERMISSIONS.ADMIN_ENTERPRISE_READ,
    PERMISSIONS.ADMIN_TENANT_READ,
  ]);
  const canUsers = hasPermission(permissions, PERMISSIONS.ADMIN_USER_READ);
  const canRoles = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ);
  const canAudit = hasPermission(permissions, PERMISSIONS.ADMIN_AUDIT_LOG_READ);

  const tenantsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.OVERVIEW,
      'tenants',
    ),
    queryFn: () =>
      adminApi.enterprisesPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: COUNT_ONLY_PAGE_SIZE,
      }),
    enabled: canTenants,
  });
  const usersQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.OVERVIEW,
      'users',
    ),
    queryFn: () =>
      adminApi.usersPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: COUNT_ONLY_PAGE_SIZE,
      }),
    enabled: canUsers,
  });
  const rolesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.OVERVIEW,
      'roles',
    ),
    queryFn: () =>
      adminApi.rolesPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: COUNT_ONLY_PAGE_SIZE,
      }),
    enabled: canRoles,
  });
  const auditQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.OVERVIEW,
      'audit',
    ),
    queryFn: () =>
      adminApi.auditLogs({
        page: PAGINATION.DEFAULT_PAGE,
        size: COUNT_ONLY_PAGE_SIZE,
      }),
    enabled: canAudit,
  });

  const cards: OverviewCard[] = [];
  if (canTenants) {
    cards.push({
      key: 'tenants',
      labelId: 'platformAdmin.tenants',
      hintId: 'platformAdmin.overview.tenantsHint',
      loading: tenantsQuery.isLoading,
      error: tenantsQuery.isError,
      value: tenantsQuery.data?.total ?? 0,
    });
  }
  if (canUsers) {
    cards.push({
      key: 'users',
      labelId: 'platformAdmin.users',
      hintId: 'platformAdmin.overview.usersHint',
      loading: usersQuery.isLoading,
      error: usersQuery.isError,
      value: usersQuery.data?.total ?? 0,
    });
  }
  if (canRoles) {
    cards.push({
      key: 'roles',
      labelId: 'platformAdmin.roles',
      hintId: 'platformAdmin.overview.rolesHint',
      loading: rolesQuery.isLoading,
      error: rolesQuery.isError,
      value: rolesQuery.data?.total ?? 0,
    });
  }
  if (canAudit) {
    cards.push({
      key: 'audit',
      labelId: 'platformAdmin.audit',
      hintId: 'platformAdmin.overview.auditHint',
      loading: auditQuery.isLoading,
      error: auditQuery.isError,
      value: auditQuery.data?.total ?? 0,
    });
  }

  return (
    <div className="stat-grid">
      {cards.map((card) => (
        <div className="stat-card" key={card.key}>
          <div className="stat-label">
            {intl.formatMessage({ id: card.labelId })}
          </div>
          <div className="stat-value">
            {card.loading ? '…' : card.error ? '-' : card.value}
          </div>
          <div className="stat-hint">
            {intl.formatMessage({ id: card.hintId })}
          </div>
        </div>
      ))}
    </div>
  );
}
