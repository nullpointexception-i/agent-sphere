import { history, useIntl } from '@umijs/max';
import {
  Button,
  Descriptions,
  Drawer,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  TASK_AUTOMATION_LOG_STATUS,
  TASK_AUTOMATION_LOG_STATUS_CODE,
  TASK_AUTOMATION_STATUS,
} from '@/constants/status';
import type {
  TaskAutomation,
  TaskAutomationLog,
} from '@/services/agentSphere/taskAutomation';
import { formatTime } from '@/utils/format';
import {
  type AutomationLogResultView,
  logInputMessage,
  logResultView,
} from '../automationLogModel';

interface AutomationLogsDrawerProps {
  open: boolean;
  record: TaskAutomation | null;
  logs: TaskAutomationLog[];
  loading: boolean;
  onClose: () => void;
}

export default function AutomationLogsDrawer({
  open,
  record,
  logs,
  loading,
  onClose,
}: AutomationLogsDrawerProps) {
  const intl = useIntl();
  const t = (id: string, defaultMessage: string) =>
    intl.formatMessage({ id, defaultMessage });

  const logStatusTag = (status: string) => {
    const meta = TASK_AUTOMATION_LOG_STATUS[status];
    return meta ? (
      <Tag color={meta.color}>{t(meta.labelKey, status)}</Tag>
    ) : (
      <Tag>{status}</Tag>
    );
  };

  const recordStatusTag = (status: string) => {
    const meta = TASK_AUTOMATION_STATUS[status];
    return meta ? (
      <Tag color={meta.color}>{t(meta.labelKey, status)}</Tag>
    ) : (
      <Tag>{status}</Tag>
    );
  };

  const resultSummary = (log: TaskAutomationLog) => {
    const view: AutomationLogResultView = logResultView(log);
    if (view.kind === 'running') {
      return (
        <Typography.Text type="secondary">
          {t('pages.periodicTasks.logRunning', 'Running…')}
        </Typography.Text>
      );
    }
    if (view.kind === 'empty') {
      return '-';
    }
    const failedWithError =
      log.status === TASK_AUTOMATION_LOG_STATUS_CODE.FAILED && !!view.error;
    const text = failedWithError ? view.error : view.text;
    return (
      <Typography.Text
        type={view.kind === 'error' || failedWithError ? 'danger' : undefined}
        ellipsis={{ tooltip: text }}
        style={{ display: 'block', maxWidth: 240 }}
      >
        {text}
      </Typography.Text>
    );
  };

  const columns: ColumnsType<TaskAutomationLog> = [
    {
      title: t('pages.periodicTasks.scheduledFire', 'Scheduled'),
      dataIndex: 'scheduledFireAt',
      key: 'scheduledFireAt',
      width: 160,
      render: (value: string) => formatTime(value),
    },
    {
      title: t('pages.periodicTasks.actualFire', 'Actual'),
      dataIndex: 'actualFireAt',
      key: 'actualFireAt',
      width: 160,
      render: (value: string | null | undefined) => formatTime(value),
    },
    {
      title: t('pages.periodicTasks.status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (value: string) => logStatusTag(value),
    },
    {
      title: t('pages.periodicTasks.logInput', 'Input'),
      key: 'input',
      width: 230,
      render: (_, log) => {
        const text = logInputMessage(log);
        return text ? (
          <Typography.Text
            ellipsis={{ tooltip: text }}
            style={{ display: 'block', maxWidth: 210 }}
          >
            {text}
          </Typography.Text>
        ) : (
          '-'
        );
      },
    },
    {
      title: t('pages.periodicTasks.logResult', 'Result'),
      key: 'result',
      width: 260,
      render: (_, log) => resultSummary(log),
    },
    {
      title: 'Run',
      dataIndex: 'runId',
      key: 'runId',
      width: 90,
      render: (value: number | null | undefined, log) =>
        value ? (
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            onClick={() => history.push(`/chat/${log.sessionId}`)}
          >
            #{value}
          </Button>
        ) : (
          '-'
        ),
    },
    {
      title: t('pages.periodicTasks.duration', 'Duration'),
      dataIndex: 'durationMs',
      key: 'durationMs',
      width: 100,
      render: (value: number | null | undefined) =>
        value == null ? '-' : `${value} ms`,
    },
  ];

  const expandedRowRender = (log: TaskAutomationLog) => {
    const input = log.input;
    const view = logResultView(log);
    const message = logInputMessage(log);
    const deviceId = input?.deviceConnectionId;
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div>
          <Typography.Text strong>
            {t('pages.periodicTasks.logDetailInput', 'Trigger input')}
          </Typography.Text>
          {message ? (
            <Typography.Paragraph
              copyable={{ text: message }}
              style={{
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                margin: '8px 0',
              }}
            >
              {message}
            </Typography.Paragraph>
          ) : (
            <Typography.Paragraph type="secondary" style={{ margin: '8px 0' }}>
              {t('pages.periodicTasks.logNoInput', 'No input recorded')}
            </Typography.Paragraph>
          )}
          {input ? (
            <Descriptions size="small" column={2}>
              <Descriptions.Item
                label={t(
                  'pages.periodicTasks.logNoClarification',
                  'No clarification',
                )}
              >
                {String(input.noClarification === true)}
              </Descriptions.Item>
              <Descriptions.Item
                label={t(
                  'pages.periodicTasks.logDeviceConnection',
                  'Device connection',
                )}
              >
                {deviceId == null
                  ? t(
                      'pages.periodicTasks.logSessionDefault',
                      'Session default',
                    )
                  : `#${deviceId}`}
              </Descriptions.Item>
            </Descriptions>
          ) : null}
        </div>
        <div>
          <Typography.Text strong>
            {t('pages.periodicTasks.logDetailResult', 'Execution result')}
          </Typography.Text>
          {view.kind === 'text' ? (
            <>
              <Typography.Paragraph
                copyable={{ text: view.text }}
                style={{
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  margin: '8px 0',
                }}
              >
                {view.text}
              </Typography.Paragraph>
              {view.error ? (
                <Typography.Paragraph
                  type="danger"
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: '8px 0',
                  }}
                >
                  <Typography.Text strong>
                    {t('pages.periodicTasks.logError', 'Error')}:{' '}
                  </Typography.Text>
                  {view.error}
                </Typography.Paragraph>
              ) : null}
            </>
          ) : view.kind === 'error' ? (
            <Typography.Paragraph
              type="danger"
              style={{
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                margin: '8px 0',
              }}
            >
              {view.text}
            </Typography.Paragraph>
          ) : view.kind === 'running' ? (
            <Typography.Paragraph type="secondary" style={{ margin: '8px 0' }}>
              {t('pages.periodicTasks.logRunning', 'Running…')}
            </Typography.Paragraph>
          ) : (
            <Typography.Paragraph type="secondary" style={{ margin: '8px 0' }}>
              {t('pages.periodicTasks.logNoResult', 'No result yet')}
            </Typography.Paragraph>
          )}
        </div>
      </Space>
    );
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={1080}
      title={
        record
          ? `${t('pages.periodicTasks.logsTitle', 'Trigger logs')} · ${record.name}`
          : t('pages.periodicTasks.logsTitle', 'Trigger logs')
      }
    >
      {record ? (
        <Descriptions size="small" column={3} style={{ marginBottom: 16 }}>
          <Descriptions.Item label={t('pages.periodicTasks.cron', 'Cron')}>
            <Typography.Text code>{record.cron}</Typography.Text>
          </Descriptions.Item>
          <Descriptions.Item
            label={t('pages.periodicTasks.timezone', 'Timezone')}
          >
            {record.timezone}
          </Descriptions.Item>
          <Descriptions.Item label={t('pages.periodicTasks.status', 'Status')}>
            {recordStatusTag(record.status)}
          </Descriptions.Item>
        </Descriptions>
      ) : null}
      <Table<TaskAutomationLog>
        rowKey="id"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={logs}
        expandable={{ expandedRowRender }}
        scroll={{ x: 1110 }}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
      />
    </Drawer>
  );
}
