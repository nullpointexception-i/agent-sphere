import { ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { HUB_KIND, type HubKind } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import {
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_PAGE_SIZE,
  platformAdminQueryKey,
} from '../constants';
import {
  buildPlatformHubQuery,
  canTakedownPlatformHub,
  PLATFORM_HUB_KIND_EMPTY_KEYS,
  PLATFORM_HUB_KIND_LABEL_KEYS,
  resolveAllowedPlatformHubKinds,
} from '../model';
import type { PlatformHubEntry } from '../types';

const SEARCH_WIDTH = 220;

export function PlatformHubsSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const allowedKinds = useMemo(
    () => resolveAllowedPlatformHubKinds(permissions),
    [permissions],
  );
  const [kind, setKind] = useState<HubKind>(
    () => allowedKinds[0] ?? HUB_KIND.MCP,
  );
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    if (allowedKinds.length && !allowedKinds.includes(kind)) {
      setKind(allowedKinds[0]);
      setPage(PAGINATION.DEFAULT_PAGE);
      setKeyword('');
    }
  }, [allowedKinds, kind]);

  const kindAllowed = allowedKinds.includes(kind);
  const hubQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.PLATFORM_HUBS,
      kind,
      page,
      keyword,
    ),
    queryFn: () => {
      const params = buildPlatformHubQuery(page, keyword);
      if (kind === HUB_KIND.MCP) return capabilityApi.mcpHub(params);
      if (kind === HUB_KIND.SKILL) return capabilityApi.skillHub(params);
      return capabilityApi.cliHub(params);
    },
    enabled: kindAllowed,
  });

  const rows = (hubQuery.data?.records ?? []) as PlatformHubEntry[];
  const total = hubQuery.data?.total ?? 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: platformAdminQueryKey(
        tenantId,
        PLATFORM_ADMIN_QUERY_KEYS.PLATFORM_HUBS,
      ),
    });
  };

  const takedown = (record: PlatformHubEntry) => {
    const name = record.name || `#${record.id}`;
    modal.confirm({
      title: intl.formatMessage({ id: 'platformAdmin.hubs.takedownTitle' }),
      content: intl.formatMessage(
        { id: 'platformAdmin.hubs.takedownDesc' },
        { name },
      ),
      okText: intl.formatMessage({ id: 'platformAdmin.hubs.takedownConfirm' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          if (kind === HUB_KIND.MCP) {
            await capabilityApi.mcpHubTakedown(record.id);
          } else if (kind === HUB_KIND.SKILL) {
            await capabilityApi.skillHubTakedown(record.id);
          }
          message.success(
            intl.formatMessage({ id: 'platformAdmin.hubs.takedownSuccess' }),
          );
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'platformAdmin.hubs.takedownFailed' }),
            ),
          );
        }
      },
    });
  };

  const showActionColumn = kind !== HUB_KIND.CLI;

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
                {intl.formatMessage({ id: PLATFORM_HUB_KIND_LABEL_KEYS[item] })}
              </button>
            ))}
          </div>
        ) : null}
        <div className="platform-admin-filters">
          <Input.Search
            size="small"
            allowClear
            style={{ width: SEARCH_WIDTH }}
            placeholder={intl.formatMessage({
              id: 'platformAdmin.hubs.searchPlaceholder',
            })}
            onSearch={(value) => {
              setKeyword(value.trim());
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={hubQuery.isFetching}
            onClick={() => void hubQuery.refetch()}
          >
            {intl.formatMessage({ id: 'common.refresh' })}
          </Button>
        </div>
      </div>

      {!allowedKinds.length ? (
        <div className="empty-block">
          {intl.formatMessage({ id: 'platformAdmin.hubs.noPermission' })}
        </div>
      ) : (
        <QueryFeedback
          loading={hubQuery.isLoading}
          error={hubQuery.error}
          onRetry={() => void hubQuery.refetch()}
        >
          {kind === HUB_KIND.CLI ? (
            <div className="hint-banner">
              {intl.formatMessage({ id: 'platformAdmin.hubs.cliGapNotice' })}
            </div>
          ) : null}
          <div className="color-card">
            <DataTable<PlatformHubEntry>
              rowKey="id"
              dataSource={rows}
              columns={[
                {
                  title: intl.formatMessage({ id: 'common.name' }),
                  dataIndex: 'name',
                  render: (
                    value: string | null | undefined,
                    record: PlatformHubEntry,
                  ) => (
                    <div>
                      <div className="inline-actions">
                        <strong>{value || `#${record.id}`}</strong>
                        {record.mine ? (
                          <TagPill tone="purple">
                            {intl.formatMessage({ id: 'hub.mine' })}
                          </TagPill>
                        ) : null}
                      </div>
                      {record.description ? (
                        <div className="faint cell-sub">
                          {record.description}
                        </div>
                      ) : null}
                    </div>
                  ),
                },
                {
                  title: intl.formatMessage({
                    id: 'platformAdmin.hubs.publisher',
                  }),
                  dataIndex: 'publisherName',
                  width: 150,
                  render: (value: string | null | undefined) => value || '-',
                },
                {
                  title: intl.formatMessage({ id: 'platformAdmin.hubs.scope' }),
                  dataIndex: 'scopeKind',
                  width: 130,
                  render: (value: string | null | undefined) => (
                    <ResourceScopeBadge scope={value} />
                  ),
                },
                {
                  title: intl.formatMessage({
                    id: 'platformAdmin.hubs.version',
                  }),
                  dataIndex: 'version',
                  width: 90,
                  render: (value: number | null | undefined) =>
                    value == null ? '-' : `v${value}`,
                },
                {
                  title: intl.formatMessage({
                    id: 'platformAdmin.hubs.metrics',
                  }),
                  width: 190,
                  render: (_: unknown, record: PlatformHubEntry) => (
                    <span className="faint">
                      {intl.formatMessage(
                        { id: 'platformAdmin.hubs.metricsValue' },
                        {
                          follows: record.followCount ?? 0,
                          installs: record.installCount ?? 0,
                        },
                      )}
                    </span>
                  ),
                },
                ...(showActionColumn
                  ? [
                      {
                        title: intl.formatMessage({ id: 'common.actions' }),
                        width: 120,
                        render: (
                          _: unknown,
                          record: PlatformHubEntry,
                        ) =>
                          canTakedownPlatformHub(kind, permissions) ? (
                            <Button
                              size="small"
                              danger
                              onClick={() => takedown(record)}
                            >
                              {intl.formatMessage({
                                id: 'platformAdmin.hubs.takedown',
                              })}
                            </Button>
                          ) : (
                            <span className="faint">-</span>
                          ),
                      },
                    ]
                  : []),
              ]}
              locale={{
                emptyText: intl.formatMessage({
                  id: PLATFORM_HUB_KIND_EMPTY_KEYS[kind],
                }),
              }}
            />
            <BackendPagination
              page={page}
              pageSize={PLATFORM_PAGE_SIZE}
              total={total}
              onChange={(next) => setPage(next)}
            />
          </div>
        </QueryFeedback>
      )}
    </>
  );
}
