import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Input,
  Select,
  Switch,
  type TableProps,
} from 'antd';
import { useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { HUB_KIND, RESOURCE_SCOPE } from '@/constants/status';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';

type HubKind = (typeof HUB_KIND)[keyof typeof HUB_KIND];
const SCOPE_FILTER_ALL = 'ALL';
const HUB_SCOPE_FILTERS = [
  SCOPE_FILTER_ALL,
  RESOURCE_SCOPE.PLATFORM,
  RESOURCE_SCOPE.ENTERPRISE,
  RESOURCE_SCOPE.ORGANIZATION,
] as const;

export function HubSettings() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [kind, setKind] = useState<HubKind>(HUB_KIND.MCP);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [scopeFilter, setScopeFilter] = useState<string>(SCOPE_FILTER_ALL);
  const [autoUpdate, setAutoUpdate] = useState(false);
  const pageSize = PAGINATION.SETTINGS_LIST_PAGE_SIZE;

  const hubQuery = useQuery({
    queryKey: settingsQueryKeys.hub(tenantId, kind, page, keyword, scopeFilter),
    queryFn: () => {
      const params = {
        page,
        size: pageSize,
        keyword: keyword || undefined,
        scopeKind: scopeFilter === SCOPE_FILTER_ALL ? undefined : scopeFilter,
      };
      if (kind === HUB_KIND.MCP) return capabilityApi.mcpHub(params);
      return capabilityApi.skillHub(params);
    },
  });

  const rows = hubQuery.data?.records || [];
  const total = hubQuery.data?.total || 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.hubPrefix(tenantId, kind),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.capabilitiesPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.all(tenantId),
    });
  };

  const runAction = async (
    action: () => Promise<unknown>,
    successKey: string,
  ) => {
    try {
      await action();
      message.success(intl.formatMessage({ id: successKey }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    }
  };

  const toggleFollow = (record: any) => {
    if (kind === HUB_KIND.MCP) {
      return record.followed
        ? capabilityApi.mcpHubUnfollow(record.id)
        : capabilityApi.mcpHubFollow(record.id);
    }
    return record.followed
      ? capabilityApi.skillHubUnfollow(record.id)
      : capabilityApi.skillHubFollow(record.id);
  };

  const installItem = (record: any) => {
    if (kind === HUB_KIND.MCP)
      return capabilityApi.mcpHubInstall(record.id, autoUpdate);
    return capabilityApi.skillHubInstall(record.id, autoUpdate);
  };

  const installed = (record: any): boolean =>
    kind === HUB_KIND.MCP
      ? Boolean(record.installedMcpId)
      : Boolean(record.installedSkillId);

  const columns: TableProps<any>['columns'] = useMemo(
    () => [
      {
        title: intl.formatMessage({ id: 'common.name' }),
        dataIndex: 'name',
        width: 280,
        render: (value: string, record: any) => (
          <div className="hub-name-cell">
            <div className="hub-name-title">
              <strong title={value || undefined}>{value}</strong>
              {record.mine ? (
                <TagPill tone="purple">
                  {intl.formatMessage({ id: 'hub.mine' })}
                </TagPill>
              ) : null}
            </div>
            {record.description ? (
              <div
                className="hub-name-desc faint"
                title={record.description || undefined}
              >
                {record.description}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        title: intl.formatMessage({ id: 'hub.publisher' }),
        dataIndex: 'publisherName',
        width: 130,
        render: (value: string) => value || '-',
      },
      {
        title: intl.formatMessage({ id: 'hub.publishScope' }),
        dataIndex: 'scopeKind',
        width: 130,
        render: (value: string) => (
          <TagPill tone={value === RESOURCE_SCOPE.PLATFORM ? 'purple' : 'blue'}>
            {intl.formatMessage({
              id: `hub.scope.${value || RESOURCE_SCOPE.ORGANIZATION}`,
            })}
          </TagPill>
        ),
      },
      {
        title: intl.formatMessage({ id: 'common.version' }),
        dataIndex: 'version',
        width: 80,
        render: (value: number) => (value == null ? '-' : `v${value}`),
      },
      {
        title: intl.formatMessage({ id: 'hub.metrics' }),
        width: 150,
        render: (_: unknown, record: any) => (
          <span className="faint">
            {intl.formatMessage({ id: 'hub.follows' })}{' '}
            {record.followCount ?? 0} ·{' '}
            {intl.formatMessage({ id: 'hub.installs' })}{' '}
            {record.installCount ?? 0}
          </span>
        ),
      },
      {
        title: intl.formatMessage({ id: 'common.actions' }),
        width: 250,
        render: (_: unknown, record: any) => (
          <div className="table-actions">
            <Button
              size="small"
              onClick={() =>
                void runAction(
                  () => toggleFollow(record),
                  record.followed ? 'hub.unfollowSuccess' : 'hub.followSuccess',
                )
              }
            >
              {intl.formatMessage({
                id: record.followed ? 'common.unfollow' : 'common.follow',
              })}
            </Button>
            {!record.mine ? (
              <Button
                size="small"
                type="primary"
                disabled={installed(record)}
                onClick={() =>
                  void runAction(
                    () => installItem(record),
                    'hub.installSuccess',
                  )
                }
              >
                {intl.formatMessage({
                  id: installed(record)
                    ? 'hub.installedLocal'
                    : 'common.install',
                })}
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [autoUpdate, intl, kind],
  );

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.hub' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.hubDesc' })}</p>
        <div className="section-title">
          <div className="pill-tabs">
            {[HUB_KIND.MCP, HUB_KIND.SKILL].map((item) => (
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
                {intl.formatMessage({ id: `hub.kind.${item}` })}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            <span className="faint inline-switch-label">
              {intl.formatMessage({ id: 'hub.installWithAutoUpdate' })}
              <Switch
                size="small"
                checked={autoUpdate}
                onChange={setAutoUpdate}
              />
            </span>
            <Select
              size="small"
              style={{ width: 150 }}
              value={scopeFilter}
              onChange={(value) => {
                setScopeFilter(value);
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
              options={HUB_SCOPE_FILTERS.map((item) => ({
                value: item,
                label: intl.formatMessage({
                  id:
                    item === SCOPE_FILTER_ALL
                      ? 'hub.scopeFilterAll'
                      : `hub.scope.${item}`,
                }),
              }))}
            />
            <Input.Search
              size="small"
              allowClear
              style={{ width: 180 }}
              placeholder={intl.formatMessage({ id: 'common.search' })}
              onSearch={(value) => {
                setKeyword(value.trim());
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
            />
          </div>
        </div>
      </div>
      <DataTable
        rowKey="id"
        loading={hubQuery.isLoading}
        dataSource={rows}
        columns={columns}
        locale={{
          emptyText: intl.formatMessage({
            id: `hub.${kind.toLowerCase()}Empty`,
          }),
        }}
      />
      <BackendPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onChange={(next) => setPage(next)}
      />
    </>
  );
}
