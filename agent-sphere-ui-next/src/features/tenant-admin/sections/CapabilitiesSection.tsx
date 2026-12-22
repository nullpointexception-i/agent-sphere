import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Input,
  Select,
  Space,
  type TableProps,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission } from '@/constants/permissions';
import { HUB_KIND, RESOURCE_SCOPE } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import {
  HUB_SCOPE_FILTER_ALL,
  HUB_SCOPE_FILTER_LABEL_KEYS,
  HUB_SCOPE_FILTER_OPTIONS,
  type HubScopeFilter,
} from '@/features/settings/hub/hub.constants';
import { fetchHubPage } from '@/features/settings/hub/hubApi';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  HUB_KIND_EMPTY_KEYS,
  HUB_KIND_LABEL_KEYS,
  HUB_KIND_OPTIONS,
  HUB_KIND_PERMISSIONS,
  TENANT_ADMIN_QUERY_KEYS,
  type HubKind,
} from '../tenantAdmin.constants';
import { EMPTY_VALUE, type HubEntry } from '../tenantAdmin.models';
import {
  canTakedownHubEntry,
  canWithdrawCliHubEntry,
  isInheritedEnterpriseScope,
  isSharedResourceReadOnly,
} from '../shared/sharedResourcesModel';
import { HubDetailModal } from '../shared/components/HubDetailModal';

interface AdminHubEntry extends HubEntry {
  scopeKind?: string | null;
  sourceMcpId?: number | null;
  sourceSkillId?: number | null;
  sourceCliId?: number | null;
}

interface HubDetailTarget {
  id: number;
  kind: HubKind;
  name?: string;
}

const CAPABILITIES_TABLE_COLUMN_WIDTHS = {
  name: 240,
  scope: 200,
  publisher: 140,
  version: 90,
  metrics: 200,
  actions: 180,
} as const;
const CAPABILITIES_TABLE_SCROLL_X = Object.values(
  CAPABILITIES_TABLE_COLUMN_WIDTHS,
).reduce((total, width) => total + width, 0);

export function CapabilitiesSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const readOnly = isSharedResourceReadOnly(orgContext);
  const allowedKinds = useMemo(
    () =>
      HUB_KIND_OPTIONS.filter((kind) =>
        hasPermission(permissions, HUB_KIND_PERMISSIONS[kind]),
      ),
    [permissions],
  );
  const [kind, setKind] = useState<HubKind>(
    () => allowedKinds[0] ?? HUB_KIND_OPTIONS[0],
  );
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [scopeFilter, setScopeFilter] = useState<HubScopeFilter>(
    RESOURCE_SCOPE.ENTERPRISE,
  );
  const [detailTarget, setDetailTarget] = useState<HubDetailTarget | null>(
    null,
  );

  useEffect(() => {
    if (allowedKinds.length && !allowedKinds.includes(kind)) {
      setKind(allowedKinds[0]);
      setPage(PAGINATION.DEFAULT_PAGE);
      setKeyword('');
    }
  }, [allowedKinds, kind]);

  const kindAllowed = allowedKinds.includes(kind);
  const hubQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.HUB(
      tenantId,
      kind,
      page,
      keyword,
      scopeFilter,
    ),
    queryFn: () =>
      fetchHubPage(kind, {
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
        scopeKind:
          scopeFilter === HUB_SCOPE_FILTER_ALL ? undefined : scopeFilter,
      }),
    enabled: kindAllowed && !orgContext.isLoading,
  });

  const rows = (hubQuery.data?.records || []) as AdminHubEntry[];
  const total = hubQuery.data?.total || 0;

  const invalidateHub = () => {
    void queryClient.invalidateQueries({
      queryKey: TENANT_ADMIN_QUERY_KEYS.HUB(tenantId),
    });
  };

  const takedown = (record: AdminHubEntry) => {
    if (!canTakedownHubEntry(permissions, orgContext, kind, record.scopeKind)) {
      return;
    }
    const label = record.name || `#${record.id}`;
    modal.confirm({
      title: intl.formatMessage({
        id: 'tenantAdmin.capabilities.takedownTitle',
      }),
      content: intl.formatMessage(
        { id: 'tenantAdmin.capabilities.takedownConfirm' },
        { name: label },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          if (kind === HUB_KIND.MCP) {
            await capabilityApi.mcpHubTakedown(record.id);
          } else if (kind === HUB_KIND.SKILL) {
            await capabilityApi.skillHubTakedown(record.id);
          }
          message.success(
            intl.formatMessage({
              id: 'tenantAdmin.capabilities.takedownSuccess',
            }),
          );
          if (rows.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
            setPage(page - 1);
          }
          invalidateHub();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const withdrawCli = (record: AdminHubEntry) => {
    if (
      !record.sourceCliId ||
      !canWithdrawCliHubEntry(permissions, orgContext, record)
    ) {
      return;
    }
    const label = record.name || `#${record.id}`;
    modal.confirm({
      title: intl.formatMessage({
        id: 'tenantAdmin.capabilities.withdrawTitle',
      }),
      content: intl.formatMessage(
        { id: 'capabilities.withdrawConfirm' },
        { name: label },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await capabilityApi.cliWithdraw(record.sourceCliId as number);
          message.success(
            intl.formatMessage({ id: 'capabilities.withdrawSuccess' }),
          );
          if (rows.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
            setPage(page - 1);
          }
          invalidateHub();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const columns: TableProps<AdminHubEntry>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.roles.columnName' }),
      dataIndex: 'name',
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.name,
      render: (value: string, record: AdminHubEntry) => (
        <div>
          <div className="inline-actions">
            <strong>{value || `#${record.id}`}</strong>
            {record.mine ? (
              <TagPill tone="purple">
                {intl.formatMessage({ id: 'tenantAdmin.capabilities.mine' })}
              </TagPill>
            ) : null}
          </div>
          {record.description ? (
            <div className="faint cell-sub">{record.description}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'resources.scope.label' }),
      dataIndex: 'scopeKind',
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.scope,
      render: (value: string | null | undefined, record: AdminHubEntry) => (
        <ResourceScopeBadge
          scope={value || record.scopeKind}
          readOnlyInherited={isInheritedEnterpriseScope(
            value || record.scopeKind,
            orgContext,
          )}
        />
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.publisher' }),
      dataIndex: 'publisherName',
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.publisher,
      render: (value: string) => value || EMPTY_VALUE,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.version' }),
      dataIndex: 'version',
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.version,
      render: (value: number) => (value == null ? EMPTY_VALUE : `v${value}`),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.metrics' }),
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.metrics,
      render: (_: unknown, record: AdminHubEntry) => (
        <span className="faint">
          {intl.formatMessage(
            { id: 'tenantAdmin.capabilities.metricsValue' },
            {
              follows: record.followCount ?? 0,
              installs: record.installCount ?? 0,
            },
          )}
        </span>
      ),
    },
    {
      title: intl.formatMessage({ id: 'common.actions' }),
      width: CAPABILITIES_TABLE_COLUMN_WIDTHS.actions,
      fixed: 'right',
      render: (_: unknown, record: AdminHubEntry) => (
        <Space size={4}>
          <Button
            size="small"
            type="link"
            onClick={() =>
              setDetailTarget({ id: record.id, kind, name: record.name })
            }
          >
            {intl.formatMessage({ id: 'tenantAdmin.action.viewDetail' })}
          </Button>
          {canTakedownHubEntry(
            permissions,
            orgContext,
            kind,
            record.scopeKind,
          ) ? (
            <Button
              size="small"
              type="link"
              danger
              onClick={() => takedown(record)}
            >
              {intl.formatMessage({ id: 'tenantAdmin.capabilities.takedown' })}
            </Button>
          ) : null}
          {kind === HUB_KIND.CLI &&
          canWithdrawCliHubEntry(permissions, orgContext, record) ? (
            <Button
              size="small"
              type="link"
              danger
              onClick={() => withdrawCli(record)}
            >
              {intl.formatMessage({ id: 'capabilities.withdraw' })}
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  const scopeOptions = HUB_SCOPE_FILTER_OPTIONS.map((item) => ({
    value: item,
    label: intl.formatMessage({ id: HUB_SCOPE_FILTER_LABEL_KEYS[item] }),
  }));

  return (
    <>
      <div className="section-title">
        {allowedKinds.length ? (
          <div className="pill-tabs">
            {allowedKinds.map((item) => (
              <button
                key={item}
                type="button"
                className={kind === item ? 'active' : ''}
                onClick={() => {
                  setKind(item);
                  setPage(PAGINATION.DEFAULT_PAGE);
                  setKeyword('');
                }}
              >
                {intl.formatMessage({ id: HUB_KIND_LABEL_KEYS[item] })}
              </button>
            ))}
          </div>
        ) : (
          <span>
            {intl.formatMessage({ id: 'tenantAdmin.nav.capabilities' })}
          </span>
        )}
        {allowedKinds.length ? (
          <div className="inline-actions">
            <Select
              size="small"
              style={{ width: 150 }}
              value={scopeFilter}
              options={scopeOptions}
              aria-label={intl.formatMessage({
                id: 'tenantAdmin.capabilities.scopeFilterLabel',
              })}
              onChange={(value: HubScopeFilter) => {
                setScopeFilter(value);
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
            />
            <Input.Search
              size="small"
              allowClear
              style={{ width: 200 }}
              placeholder={intl.formatMessage({
                id: 'tenantAdmin.action.search',
              })}
              onSearch={(value) => {
                setKeyword(value.trim());
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
            />
          </div>
        ) : null}
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: 'tenantAdmin.capabilities.sectionDescription',
        })}
      </p>
      {kind === HUB_KIND.CLI && !readOnly ? (
        <p className="tenant-admin-section-desc">
          {intl.formatMessage({
            id: 'tenantAdmin.capabilities.cliGovernanceHint',
          })}
        </p>
      ) : null}
      {allowedKinds.length ? (
        <QueryFeedback
          loading={hubQuery.isLoading}
          error={hubQuery.error}
          onRetry={() => void hubQuery.refetch()}
        >
          <div className="color-card">
            <DataTable<AdminHubEntry>
              rowKey="id"
              dataSource={rows}
              columns={columns}
              scroll={{ x: CAPABILITIES_TABLE_SCROLL_X }}
              locale={{
                emptyText: intl.formatMessage({
                  id: keyword
                    ? 'hub.emptySearch'
                    : HUB_KIND_EMPTY_KEYS[kind],
                }),
              }}
            />
            <BackendPagination
              page={page}
              pageSize={PAGINATION.COMPACT_PAGE_SIZE}
              total={total}
              onChange={(next) => setPage(next)}
            />
          </div>
        </QueryFeedback>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'tenantAdmin.capabilities.noPermission' })}
        </div>
      )}
      <HubDetailModal
        open={Boolean(detailTarget)}
        kind={detailTarget?.kind ?? kind}
        hubId={detailTarget?.id ?? null}
        fallbackName={detailTarget?.name}
        onClose={() => setDetailTarget(null)}
      />
    </>
  );
}
