import { ReloadOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { deviceApi } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import { DESKTOP_TOOL_RUN_ACTIVE_STATUSES } from './desktopConstants';

const STATUS_TONES: Record<string, TagTone> = {
  QUEUED: 'amber',
  RUNNING: 'blue',
  SUCCEEDED: 'green',
  FAILED: 'red',
  CANCELLED: 'default',
};

function formatRunTime(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function LocalToolRunsTable({
  connectionId,
}: {
  connectionId?: number;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!connectionId) {
      setRuns([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await deviceApi.toolRuns({ connectionId });
      setRuns(Array.isArray(rows) ? rows : []);
    } catch {
      setRuns([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [connectionId]);

  const cancel = async (id: number) => {
    try {
      await deviceApi.cancelRun(id);
      message.success(
        intl.formatMessage({ id: 'desktop.localTools.runs.cancelled' }),
      );
      await load();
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
        >
          {intl.formatMessage({ id: 'desktop.localTools.runs.refresh' })}
        </Button>
      </div>
      <DataTable<any>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={runs}
        scroll={{ y: 220 }}
        locale={{
          emptyText: intl.formatMessage({
            id: 'desktop.localTools.runs.empty',
          }),
        }}
        columns={[
          {
            title: intl.formatMessage({ id: 'desktop.localTools.runs.tool' }),
            dataIndex: 'toolName',
            width: 130,
            ellipsis: true,
            render: (value: string, run: any) => value || `#${run.toolId}`,
          },
          {
            title: intl.formatMessage({ id: 'desktop.localTools.runs.status' }),
            dataIndex: 'status',
            width: 110,
            render: (value: string, run: any) => (
              <Space size={4}>
                <TagPill tone={STATUS_TONES[value] || 'default'}>
                  {value}
                </TagPill>
                {typeof run.progress === 'number' && run.progress > 0 ? (
                  <Typography.Text type="secondary">
                    {run.progress}%
                  </Typography.Text>
                ) : null}
              </Space>
            ),
          },
          {
            title: intl.formatMessage({
              id: 'desktop.localTools.runs.started',
            }),
            dataIndex: 'startedAt',
            width: 170,
            render: (value: string, run: any) =>
              formatRunTime(value ?? run.createdAt),
          },
          {
            title: '',
            width: 80,
            render: (_value: unknown, run: any) =>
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
    </div>
  );
}
