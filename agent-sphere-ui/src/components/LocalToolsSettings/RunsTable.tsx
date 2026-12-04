import { ReloadOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App, Button, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { agentApi } from '@/services/agentSphere/api';

const STATUS_COLORS: Record<string, string> = {
  QUEUED: 'gold',
  RUNNING: 'blue',
  SUCCEEDED: 'green',
  FAILED: 'red',
  CANCELLED: 'default',
};

const ACTIVE_STATUSES = new Set(['QUEUED', 'RUNNING']);

export interface LocalToolRunsTableProps {
  connectionId?: number;
}

function formatTime(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

/** Recent local tool calls for this desktop; the server stores metadata only. */
export function LocalToolRunsTable({ connectionId }: LocalToolRunsTableProps) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const t = (id: string, defaultMessage: string) =>
    intl.formatMessage({ id: `desktop.localTools.${id}`, defaultMessage });

  const load = async () => {
    if (!connectionId) {
      setRuns([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await agentApi.localTools.runs({ connectionId });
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
      await agentApi.localTools.cancelRun(id);
      message.success(t('runs.cancelled', 'Cancellation requested'));
      await load();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size={8}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
        <Typography.Text type="secondary">
          {t(
            'runs.hint',
            'Reference only: videos and audio stay on this computer.',
          )}
        </Typography.Text>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          onClick={load}
          loading={loading}
        >
          {t('runs.refresh', 'Refresh')}
        </Button>
      </Space>
      <Table
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={runs}
        pagination={false}
        scroll={{ y: 220 }}
        locale={{ emptyText: t('runs.empty', 'No local tool calls yet') }}
        columns={[
          {
            title: t('runs.tool', 'Tool'),
            dataIndex: 'toolName',
            width: 130,
            ellipsis: true,
            render: (value: string, run: any) => value || `#${run.toolId}`,
          },
          {
            title: t('runs.status', 'Status'),
            dataIndex: 'status',
            width: 110,
            render: (value: string, run: any) => (
              <Space size={4}>
                <Tooltip title={run.errorMessage || run.summary}>
                  <Tag color={STATUS_COLORS[value] ?? 'default'}>{value}</Tag>
                </Tooltip>
                {typeof run.progress === 'number' && run.progress > 0 ? (
                  <Typography.Text type="secondary">
                    {run.progress}%
                  </Typography.Text>
                ) : null}
              </Space>
            ),
          },
          {
            title: t('runs.started', 'Started'),
            dataIndex: 'startedAt',
            width: 170,
            render: (value: string, run: any) =>
              formatTime(value ?? run.createdAt),
          },
          {
            title: '',
            width: 80,
            render: (_: unknown, run: any) =>
              ACTIVE_STATUSES.has(run.status) ? (
                <Button
                  size="small"
                  danger
                  type="link"
                  onClick={() => cancel(run.id)}
                >
                  {t('runs.cancel', 'Cancel')}
                </Button>
              ) : null,
          },
        ]}
      />
    </Space>
  );
}
