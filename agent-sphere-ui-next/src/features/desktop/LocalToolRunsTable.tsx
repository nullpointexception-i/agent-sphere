import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Button, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { deviceApi, type DeviceToolRun } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import {
  DESKTOP_TOOL_RUN_ACTIVE_STATUSES,
  DESKTOP_TOOL_RUN_PAGE_SIZE,
  DESKTOP_TOOL_RUN_STATUS,
  DESKTOP_TOOL_RUN_STATUS_LABEL_KEYS,
  DESKTOP_TOOL_RUNS_SCROLL_HEIGHT,
} from './desktopConstants';
import { formatDeviceDateTime } from './localDevicesModel';
import { desktopQueryKeys } from './queryKeys';

const STATUS_TONES: Record<string, TagTone> = {
  [DESKTOP_TOOL_RUN_STATUS.QUEUED]: 'amber',
  [DESKTOP_TOOL_RUN_STATUS.RUNNING]: 'blue',
  [DESKTOP_TOOL_RUN_STATUS.SUCCEEDED]: 'green',
  [DESKTOP_TOOL_RUN_STATUS.FAILED]: 'red',
  [DESKTOP_TOOL_RUN_STATUS.CANCELLED]: 'default',
};

export function LocalToolRunsTable({
  connectionId,
}: {
  connectionId?: number;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const [pagination, setPagination] = useState<{
    connectionId?: number;
    page: number;
  }>({
    connectionId,
    page: PAGINATION.DEFAULT_PAGE,
  });

  const page =
    pagination.connectionId === connectionId
      ? pagination.page
      : PAGINATION.DEFAULT_PAGE;

  useEffect(() => {
    if (pagination.connectionId !== connectionId) {
      setPagination({
        connectionId,
        page: PAGINATION.DEFAULT_PAGE,
      });
    }
  }, [connectionId, pagination.connectionId]);

  const runsQuery = useQuery({
    queryKey: desktopQueryKeys.toolRuns(tenantId, connectionId, page),
    queryFn: ({ signal }) =>
      deviceApi.toolRunsPage(
        { connectionId, page, size: DESKTOP_TOOL_RUN_PAGE_SIZE },
        { signal },
      ),
    enabled: Boolean(connectionId),
  });

  const runs = runsQuery.data?.records ?? [];
  const total = runsQuery.data?.total ?? 0;
  const loading = Boolean(connectionId) && runsQuery.isFetching;

  const load = async () => {
    if (!connectionId) return;
    await runsQuery.refetch();
  };

  const setPage = (nextPage: number) => {
    setPagination({ connectionId, page: nextPage });
  };

  const cancel = async (id: number) => {
    try {
      await deviceApi.cancelRun(id);
      message.success(
        intl.formatMessage({ id: 'desktop.localTools.runs.cancelled' }),
      );
      await runsQuery.refetch();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
    }
  };

  return (
    <div className="desktop-tools-runs">
      <div className="desktop-tools-runs-toolbar">
        <span>
          {intl.formatMessage({ id: 'desktop.localTools.runs.hint' })}
        </span>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          onClick={() => void load()}
          loading={loading}
          disabled={!connectionId}
        >
          {intl.formatMessage({ id: 'desktop.localTools.runs.refresh' })}
        </Button>
      </div>

      {!connectionId ? (
        <div className="empty-block">
          {intl.formatMessage({
            id: 'desktop.localDevices.runs.noConnection',
          })}
        </div>
      ) : (
        <>
          {runsQuery.error ? (
            <Alert
              type="error"
              showIcon
              title={intl.formatMessage({
                id: 'desktop.localDevices.runs.loadFailed',
              })}
              description={toErrorMessage(
                runsQuery.error,
                intl.formatMessage({ id: 'desktop.common.actionFailed' }),
              )}
            />
          ) : null}
          <DataTable<DeviceToolRun>
            rowKey="id"
            size="small"
            loading={loading}
            dataSource={runs}
            scroll={{ y: DESKTOP_TOOL_RUNS_SCROLL_HEIGHT }}
            locale={{
              emptyText: intl.formatMessage({
                id: 'desktop.localTools.runs.empty',
              }),
            }}
            columns={[
              {
                title: intl.formatMessage({
                  id: 'desktop.localTools.runs.tool',
                }),
                dataIndex: 'toolName',
                width: 130,
                ellipsis: true,
                render: (value: string | undefined, run: DeviceToolRun) =>
                  value || (run.toolId != null ? `#${run.toolId}` : '-'),
              },
              {
                title: intl.formatMessage({
                  id: 'desktop.localTools.runs.status',
                }),
                dataIndex: 'status',
                width: 120,
                render: (value: string | undefined, run: DeviceToolRun) => {
                  const statusKey = value
                    ? DESKTOP_TOOL_RUN_STATUS_LABEL_KEYS[value]
                    : undefined;
                  return (
                    <Space size={4}>
                      <TagPill tone={STATUS_TONES[value ?? ''] || 'default'}>
                        {statusKey
                          ? intl.formatMessage({ id: statusKey })
                          : value || '-'}
                      </TagPill>
                      {typeof run.progress === 'number' &&
                      run.progress > 0 ? (
                        <Typography.Text type="secondary">
                          {run.progress}%
                        </Typography.Text>
                      ) : null}
                    </Space>
                  );
                },
              },
              {
                title: intl.formatMessage({
                  id: 'desktop.localTools.runs.started',
                }),
                dataIndex: 'startedAt',
                width: 170,
                render: (value: string | undefined, run: DeviceToolRun) =>
                  formatDeviceDateTime(value ?? run.createdAt),
              },
              {
                title: '',
                width: 80,
                render: (_value: unknown, run: DeviceToolRun) =>
                  run.status &&
                  DESKTOP_TOOL_RUN_ACTIVE_STATUSES.has(run.status) ? (
                    <Button
                      size="small"
                      danger
                      type="link"
                      onClick={() => void cancel(run.id)}
                    >
                      {intl.formatMessage({
                        id: 'desktop.localTools.runs.cancel',
                      })}
                    </Button>
                  ) : null,
              },
            ]}
          />
          <BackendPagination
            page={page}
            pageSize={DESKTOP_TOOL_RUN_PAGE_SIZE}
            total={total}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
