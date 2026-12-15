import {
  EditOutlined,
  HistoryOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useIntl } from '@umijs/max';
import {
  App,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import {
  TASK_AUTOMATION_LOG_STATUS,
  TASK_AUTOMATION_STATUS,
  TASK_AUTOMATION_STATUS_CODE,
} from '@/constants/status';
import {
  type TaskAutomation,
  type TaskAutomationLog,
  taskAutomationApi,
} from '@/services/agentSphere/taskAutomation';
import { formatParamDate, formatTime } from '@/utils/format';

interface EditFormValues {
  name: string;
  prompt: string;
  cron: string;
  timezone: string;
  maxRuns?: number | null;
  endAt?: dayjs.Dayjs | null;
}

export default function PeriodicTasks() {
  const intl = useIntl();
  const { message } = App.useApp();
  const [rows, setRows] = useState<TaskAutomation[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<TaskAutomation | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewTimes, setPreviewTimes] = useState<string[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logs, setLogs] = useState<TaskAutomationLog[]>([]);
  const [logRecord, setLogRecord] = useState<TaskAutomation | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);
  const [form] = Form.useForm<EditFormValues>();

  const t = (id: string, defaultMessage: string) =>
    intl.formatMessage({ id, defaultMessage });

  const load = async () => {
    setLoading(true);
    try {
      setRows((await taskAutomationApi.list()) ?? []);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openLogs = async (record: TaskAutomation) => {
    setLogRecord(record);
    setLogsOpen(true);
    setLogsLoading(true);
    try {
      setLogs((await taskAutomationApi.logs(record.id)) ?? []);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const openEdit = (record: TaskAutomation) => {
    setEditing(record);
  };

  useEffect(() => {
    if (!editing) return;
    form.setFieldsValue({
      name: editing.name,
      prompt: editing.prompt,
      cron: editing.cron,
      timezone: editing.timezone,
      maxRuns: editing.maxRuns ?? undefined,
      endAt: editing.endAt ? dayjs(editing.endAt) : null,
    });
    setPreviewTimes(editing.nextFireTimes ?? []);
  }, [editing, form]);

  const runPreview = async () => {
    try {
      const values = await form.validateFields(['cron', 'timezone']);
      setPreviewLoading(true);
      const result = await taskAutomationApi.preview({
        cron: values.cron,
        timezone: values.timezone,
        count: 3,
      });
      setPreviewTimes(result.nextFireTimes ?? []);
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    try {
      const values = await form.validateFields();
      setSaving(true);
      await taskAutomationApi.update(editing.id, {
        name: values.name,
        prompt: values.prompt,
        cron: values.cron,
        timezone: values.timezone,
        maxRuns: values.maxRuns ?? null,
        endAt: values.endAt ? formatParamDate(values.endAt) : null,
        clearEndAt: !values.endAt,
        clearMaxRuns: values.maxRuns == null,
      });
      message.success(t('pages.periodicTasks.saved', 'Automation updated'));
      setEditing(null);
      await load();
    } catch (error) {
      if (error instanceof Error) {
        message.error(error.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (
    record: TaskAutomation,
    action: 'pause' | 'resume' | 'cancel',
  ) => {
    setActingId(record.id);
    try {
      await taskAutomationApi[action](record.id);
      message.success(
        t(
          `pages.periodicTasks.${action}Success`,
          action === 'pause'
            ? 'Automation paused'
            : action === 'resume'
              ? 'Automation resumed'
              : 'Automation cancelled',
        ),
      );
      await load();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setActingId(null);
    }
  };

  const statusTag = (status: string) => {
    const meta = TASK_AUTOMATION_STATUS[status];
    return meta ? (
      <Tag color={meta.color}>{t(meta.labelKey, status)}</Tag>
    ) : (
      <Tag>{status}</Tag>
    );
  };

  const logStatusTag = (status: string) => {
    const meta = TASK_AUTOMATION_LOG_STATUS[status];
    return meta ? (
      <Tag color={meta.color}>{t(meta.labelKey, status)}</Tag>
    ) : (
      <Tag>{status}</Tag>
    );
  };

  const columns: ColumnsType<TaskAutomation> = [
    {
      title: t('pages.periodicTasks.name', 'Name'),
      dataIndex: 'name',
      key: 'name',
      width: 200,
      ellipsis: true,
    },
    {
      title: t('pages.periodicTasks.session', 'Session'),
      dataIndex: 'sessionId',
      key: 'sessionId',
      width: 110,
      render: (value: number) => (
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={() => history.push(`/chat/${value}`)}
        >
          #{value}
        </Button>
      ),
    },
    {
      title: t('pages.periodicTasks.cron', 'Cron'),
      dataIndex: 'cron',
      key: 'cron',
      width: 150,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <Typography.Text code>{value}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.timezone}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: t('pages.periodicTasks.nextFire', 'Next fire'),
      dataIndex: 'nextFireAt',
      key: 'nextFireAt',
      width: 170,
      render: (value: string | null | undefined, record) =>
        record.status === TASK_AUTOMATION_STATUS_CODE.ACTIVE ? (
          <Space direction="vertical" size={0}>
            <span>{formatTime(value)}</span>
            {record.nextFireTimes && record.nextFireTimes.length > 1 ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {record.nextFireTimes
                  .slice(1, 3)
                  .map((item) => formatTime(item))
                  .join(' · ')}
              </Typography.Text>
            ) : null}
          </Space>
        ) : (
          '-'
        ),
    },
    {
      title: t('pages.periodicTasks.status', 'Status'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (value: string) => statusTag(value),
    },
    {
      title: t('pages.periodicTasks.fireCount', 'Fired'),
      key: 'fireCount',
      width: 95,
      render: (_, record) =>
        `${record.fireCount ?? 0}/${record.maxRuns ?? '∞'}`,
    },
    {
      title: t('pages.periodicTasks.lastFire', 'Last fire'),
      dataIndex: 'lastFireAt',
      key: 'lastFireAt',
      width: 160,
      render: (value: string | null | undefined) => formatTime(value),
    },
    {
      title: t('pages.periodicTasks.lastError', 'Last error'),
      dataIndex: 'lastError',
      key: 'lastError',
      width: 200,
      ellipsis: true,
      render: (value: string | null | undefined) =>
        value ? (
          <Typography.Text type="danger" ellipsis>
            {value}
          </Typography.Text>
        ) : (
          '-'
        ),
    },
    {
      title: t('pages.periodicTasks.actions', 'Actions'),
      key: 'actions',
      fixed: 'right',
      width: 300,
      render: (_, record) => {
        const editable =
          record.status === TASK_AUTOMATION_STATUS_CODE.ACTIVE ||
          record.status === TASK_AUTOMATION_STATUS_CODE.PAUSED;
        return (
          <Space size={4} wrap>
            <Button
              size="small"
              type="link"
              icon={<EditOutlined />}
              disabled={!editable}
              onClick={() => openEdit(record)}
            >
              {t('pages.periodicTasks.edit', 'Edit')}
            </Button>
            <Button
              size="small"
              type="link"
              icon={<HistoryOutlined />}
              onClick={() => void openLogs(record)}
            >
              {t('pages.periodicTasks.logs', 'Logs')}
            </Button>
            {record.status === TASK_AUTOMATION_STATUS_CODE.ACTIVE ? (
              <Button
                size="small"
                type="link"
                icon={<PauseCircleOutlined />}
                loading={actingId === record.id}
                onClick={() => void runAction(record, 'pause')}
              >
                {t('pages.periodicTasks.pause', 'Pause')}
              </Button>
            ) : null}
            {record.status === TASK_AUTOMATION_STATUS_CODE.PAUSED ? (
              <Button
                size="small"
                type="link"
                icon={<PlayCircleOutlined />}
                loading={actingId === record.id}
                onClick={() => void runAction(record, 'resume')}
              >
                {t('pages.periodicTasks.resume', 'Resume')}
              </Button>
            ) : null}
            {editable ? (
              <Popconfirm
                title={t(
                  'pages.periodicTasks.cancelConfirm',
                  'Cancel this automation?',
                )}
                onConfirm={() => void runAction(record, 'cancel')}
              >
                <Button
                  size="small"
                  type="link"
                  danger
                  icon={<StopOutlined />}
                  loading={actingId === record.id}
                >
                  {t('pages.periodicTasks.cancel', 'Cancel')}
                </Button>
              </Popconfirm>
            ) : null}
          </Space>
        );
      },
    },
  ];

  const logColumns: ColumnsType<TaskAutomationLog> = [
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
      width: 100,
      render: (value: string) => logStatusTag(value),
    },
    {
      title: 'Run',
      dataIndex: 'runId',
      key: 'runId',
      width: 90,
      render: (value: number | null | undefined, record) =>
        value ? (
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            onClick={() => history.push(`/chat/${record.sessionId}`)}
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
    {
      title: t('pages.periodicTasks.lastError', 'Last error'),
      dataIndex: 'errorMessage',
      key: 'errorMessage',
      ellipsis: true,
      render: (value: string | null | undefined) => value ?? '-',
    },
  ];

  return (
    <PageContainer title={false} breadcrumbRender={false}>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {t('pages.periodicTasks.title', 'Periodic automations')}
          </Typography.Title>
          <Button icon={<ReloadOutlined />} onClick={() => void load()}>
            {t('pages.periodicTasks.refresh', 'Refresh')}
          </Button>
        </Space>
        <Typography.Text type="secondary">
          {t(
            'pages.periodicTasks.description',
            'Automations are created by the agent in a chat session. You can review, edit, pause, resume or cancel them here.',
          )}
        </Typography.Text>
        <Table<TaskAutomation>
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1500 }}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
        />
      </Space>

      <Modal
        open={!!editing}
        title={t('pages.periodicTasks.editTitle', 'Edit automation')}
        width={720}
        confirmLoading={saving}
        onCancel={() => setEditing(null)}
        onOk={() => void saveEdit()}
        destroyOnClose
      >
        <Form<EditFormValues>
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={{
            timezone: editing?.timezone ?? 'Asia/Shanghai',
            cron: editing?.cron,
            name: editing?.name,
            prompt: editing?.prompt,
            maxRuns: editing?.maxRuns ?? undefined,
          }}
        >
          <Form.Item
            name="name"
            label={t('pages.periodicTasks.name', 'Name')}
            rules={[{ required: true, max: 120 }]}
          >
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item
            name="prompt"
            label={t('pages.periodicTasks.prompt', 'Prompt')}
            rules={[{ required: true, max: 4000 }]}
          >
            <Input.TextArea rows={4} maxLength={4000} showCount />
          </Form.Item>
          <Space style={{ width: '100%' }} align="start">
            <Form.Item
              name="cron"
              label={t('pages.periodicTasks.cron', 'Cron')}
              rules={[{ required: true, max: 120 }]}
              style={{ width: 280 }}
              extra={t(
                'pages.periodicTasks.cronHint',
                '6 fields: second minute hour day month weekday',
              )}
            >
              <Input placeholder="0 0 9 * * *" />
            </Form.Item>
            <Form.Item
              name="timezone"
              label={t('pages.periodicTasks.timezone', 'Timezone')}
              rules={[{ required: true, max: 64 }]}
              style={{ width: 220 }}
            >
              <Input placeholder="Asia/Shanghai" />
            </Form.Item>
            <Form.Item
              label={t('pages.periodicTasks.maxRuns', 'Max runs')}
              name="maxRuns"
              style={{ width: 140 }}
            >
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              label={t('pages.periodicTasks.endAt', 'End at')}
              name="endAt"
              style={{ width: 210 }}
            >
              <DatePicker showTime style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Space>
            <Button onClick={() => void runPreview()} loading={previewLoading}>
              {t('pages.periodicTasks.preview', 'Preview next fires')}
            </Button>
            {previewTimes.length > 0 ? (
              <Typography.Text type="secondary">
                {previewTimes.map((item) => formatTime(item)).join(' · ')}
              </Typography.Text>
            ) : null}
          </Space>
        </Form>
      </Modal>

      <Drawer
        open={logsOpen}
        onClose={() => setLogsOpen(false)}
        width={900}
        title={
          logRecord
            ? `${t('pages.periodicTasks.logsTitle', 'Trigger logs')} · ${logRecord.name}`
            : t('pages.periodicTasks.logsTitle', 'Trigger logs')
        }
      >
        {logRecord ? (
          <Descriptions size="small" column={3} style={{ marginBottom: 16 }}>
            <Descriptions.Item label={t('pages.periodicTasks.cron', 'Cron')}>
              <Typography.Text code>{logRecord.cron}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item
              label={t('pages.periodicTasks.timezone', 'Timezone')}
            >
              {logRecord.timezone}
            </Descriptions.Item>
            <Descriptions.Item
              label={t('pages.periodicTasks.status', 'Status')}
            >
              {statusTag(logRecord.status)}
            </Descriptions.Item>
          </Descriptions>
        ) : null}
        <Table<TaskAutomationLog>
          rowKey="id"
          size="small"
          loading={logsLoading}
          columns={logColumns}
          dataSource={logs}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
        />
      </Drawer>
    </PageContainer>
  );
}
