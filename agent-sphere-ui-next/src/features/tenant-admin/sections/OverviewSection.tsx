import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Spin } from 'antd';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import {
  adminApi,
  applicationApi,
  capabilityApi,
} from '@/services/agentSphere/api';
import { tenantApi } from '@/services/agentSphere/auth';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  OVERVIEW_COUNT_SIZE,
  TENANT_ADMIN_QUERY_KEYS,
  TENANT_STATUS_LABEL_KEYS,
  TENANT_STATUS_UNKNOWN_KEY,
} from '../tenantAdmin.constants';
import {
  EMPTY_VALUE,
  resolveLabelKey,
  type TenantMembership,
} from '../tenantAdmin.models';

interface StatCardProps {
  label: string;
  value: number;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

function StatCard({ label, value, loading, error, onRetry }: StatCardProps) {
  const intl = useIntl();
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {loading ? <Spin size="small" /> : error ? EMPTY_VALUE : value}
      </div>
      {error ? (
        <div className="stat-hint tenant-admin-stat-error">
          <span>
            {intl.formatMessage({ id: 'tenantAdmin.overview.loadFailed' })}
          </span>
          <Button type="link" size="small" onClick={onRetry}>
            {intl.formatMessage({ id: 'tenantAdmin.action.retry' })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function OverviewSection() {
  const intl = useIntl();
  const { user, permissions } = useAuth();
  const currentTenantId = useTenantId();

  const canReadUsers = hasPermission(permissions, PERMISSIONS.ADMIN_USER_READ);
  const canReadRoles = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ);
  const canReadApps = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);
  const canReadMcpHub = hasPermission(
    permissions,
    PERMISSIONS.CAPABILITY_MCP_READ,
  );
  const canReadSkillHub = hasPermission(
    permissions,
    PERMISSIONS.CAPABILITY_SKILL_READ,
  );

  const tenantsQuery = useQuery({
    queryKey: [...TENANT_ADMIN_QUERY_KEYS.TENANTS_MINE],
    queryFn: () => tenantApi.mine(),
  });

  const usersQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(currentTenantId, 'users'),
    queryFn: () =>
      adminApi.usersPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: OVERVIEW_COUNT_SIZE,
      }),
    enabled: canReadUsers,
  });

  const rolesQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(currentTenantId, 'roles'),
    queryFn: () =>
      adminApi.rolesPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: OVERVIEW_COUNT_SIZE,
      }),
    enabled: canReadRoles,
  });

  const appsQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(currentTenantId, 'apps'),
    queryFn: () =>
      applicationApi.manageApps({
        page: PAGINATION.DEFAULT_PAGE,
        pageSize: OVERVIEW_COUNT_SIZE,
      }),
    enabled: canReadApps,
  });

  const mcpHubQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(currentTenantId, 'mcp-hub'),
    queryFn: () =>
      capabilityApi.mcpHub({
        page: PAGINATION.DEFAULT_PAGE,
        size: OVERVIEW_COUNT_SIZE,
      }),
    enabled: canReadMcpHub,
  });

  const skillHubQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(currentTenantId, 'skill-hub'),
    queryFn: () =>
      capabilityApi.skillHub({
        page: PAGINATION.DEFAULT_PAGE,
        size: OVERVIEW_COUNT_SIZE,
      }),
    enabled: canReadSkillHub,
  });

  const tenants = (tenantsQuery.data || []) as TenantMembership[];
  const currentTenant =
    tenants.find((item) => item.isCurrent) ||
    tenants.find((item) => item.tenantId === user?.currentTenantId);
  const tenantName = currentTenant?.tenantName || user?.currentTenantName;
  const tenantCode = currentTenant?.tenantCode;
  const tenantStatus = currentTenant?.tenantStatus;
  const tenantId = currentTenant?.tenantId ?? user?.currentTenantId;

  const hasAnyStat =
    canReadUsers ||
    canReadRoles ||
    canReadApps ||
    canReadMcpHub ||
    canReadSkillHub;

  return (
    <>
      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'tenantAdmin.overview.tenantInfo' })}
        </span>
      </div>
      <QueryFeedback
        loading={tenantsQuery.isLoading}
        error={tenantsQuery.error}
        onRetry={() => void tenantsQuery.refetch()}
      >
        {!currentTenant && !tenantName && tenantId == null ? (
          <div className="empty-block">
            {intl.formatMessage({ id: 'tenantAdmin.overview.noTenant' })}
          </div>
        ) : (
          <div className="color-card soft">
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'tenantAdmin.overview.tenantName' })}
              </span>
              <strong>{tenantName || EMPTY_VALUE}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'tenantAdmin.overview.tenantCode' })}
              </span>
              <strong>{tenantCode || EMPTY_VALUE}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({
                  id: 'tenantAdmin.overview.tenantStatus',
                })}
              </span>
              {tenantStatus ? (
                <TagPill
                  tone={
                    tenantStatus === TENANT_STATUS.ACTIVE ? 'green' : 'default'
                  }
                >
                  {intl.formatMessage({
                    id: resolveLabelKey(
                      TENANT_STATUS_LABEL_KEYS,
                      TENANT_STATUS_UNKNOWN_KEY,
                      tenantStatus,
                    ),
                  })}
                </TagPill>
              ) : (
                <strong>{EMPTY_VALUE}</strong>
              )}
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'tenantAdmin.overview.tenantId' })}
              </span>
              <strong>{tenantId ?? EMPTY_VALUE}</strong>
            </div>
            <div className="obs-row">
              <span>
                {intl.formatMessage({ id: 'tenantAdmin.overview.path' })}
              </span>
              <strong>
                {currentTenant?.pathNames?.length
                  ? currentTenant.pathNames.join(' / ')
                  : EMPTY_VALUE}
              </strong>
            </div>
          </div>
        )}
      </QueryFeedback>

      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.overview.stats' })}</span>
      </div>
      {hasAnyStat ? (
        <div className="stat-grid">
          {canReadUsers ? (
            <StatCard
              label={intl.formatMessage({ id: 'tenantAdmin.overview.users' })}
              value={usersQuery.data?.total ?? 0}
              loading={usersQuery.isLoading}
              error={usersQuery.error}
              onRetry={() => void usersQuery.refetch()}
            />
          ) : null}
          {canReadRoles ? (
            <StatCard
              label={intl.formatMessage({ id: 'tenantAdmin.overview.roles' })}
              value={rolesQuery.data?.total ?? 0}
              loading={rolesQuery.isLoading}
              error={rolesQuery.error}
              onRetry={() => void rolesQuery.refetch()}
            />
          ) : null}
          {canReadApps ? (
            <StatCard
              label={intl.formatMessage({ id: 'tenantAdmin.overview.apps' })}
              value={appsQuery.data?.total ?? 0}
              loading={appsQuery.isLoading}
              error={appsQuery.error}
              onRetry={() => void appsQuery.refetch()}
            />
          ) : null}
          {canReadMcpHub ? (
            <StatCard
              label={intl.formatMessage({ id: 'tenantAdmin.overview.mcpHub' })}
              value={mcpHubQuery.data?.total ?? 0}
              loading={mcpHubQuery.isLoading}
              error={mcpHubQuery.error}
              onRetry={() => void mcpHubQuery.refetch()}
            />
          ) : null}
          {canReadSkillHub ? (
            <StatCard
              label={intl.formatMessage({
                id: 'tenantAdmin.overview.skillHub',
              })}
              value={skillHubQuery.data?.total ?? 0}
              loading={skillHubQuery.isLoading}
              error={skillHubQuery.error}
              onRetry={() => void skillHubQuery.refetch()}
            />
          ) : null}
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'tenantAdmin.overview.noStats' })}
        </div>
      )}
    </>
  );
}
