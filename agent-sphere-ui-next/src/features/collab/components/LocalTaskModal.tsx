import { ReloadOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import {
  type DesktopBridgeTask,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import {
  TASK_STATUS,
  TASK_STATUS_SET,
  TASK_TABLE_SCROLL_Y,
} from '../constants';

const TASK_STATUS_TONES: Record<string, TagTone> = {
  [TASK_STATUS.RUNNING]: 'blue',
  [TASK_STATUS.WAITING_APPROVAL]: 'amber',
  [TASK_STATUS.COMPLETED]: 'green',
  [TASK_STATUS.FAILED]: 'red',
  [TASK_STATUS.CANCELLED]: 'default',
};

function taskStatusLabel(
  intl: { formatMessage: (descriptor: { id: string }) => string },
  status: string,
): string {
  if (!TASK_STATUS_SET.has(status)) return status;
  return intl.formatMessage({
    id: `collab.tasks.status.${status.toLowerCase()}`,
  });
}

export function LocalTaskModal({
  open,
  agentId,
  agentName,
  onClose,
}: {
  open: boolean;
  agentId?: number;
  agentName?: string;
  onClose: () => void;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const bridge = getDesktopBridge();
  const [tasks, setTasks] = useState<DesktopBridgeTask[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!bridge) {
      setTasks([]);
      return;
    }
    setLoading(true);
    try {
      const list = await bridge.tasks.list();
      setTasks(list ?? []);
    } catch (reason) {
      message.error(
        reason instanceof Error
          ? reason.message
          : intl.formatMessage({ id: 'collab.actionFailed' }),
      );
    } finally {
      setLoading(false);
    }
  }, [bridge, message, intl]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const cancel = async (taskId: number) => {
    if (!bridge) return;
    try {
      await bridge.tasks.cancel(taskId);
      await load();
    } catch (reason) {
      message.error(
        reason instanceof Error
          ? reason.message
          : intl.formatMessage({ id: 'collab.actionFailed' }),
      );
    }
  };

  const rows = tasks.filter(
    (task) =>
      agentId == null || task.agentId == null || task.agentId === agentId,
  );

  return (
    <Modal
      open={open}
      footer={null}
      width={1040}
      destroyOnHidden
      className="collab-tasks-modal"
      onCancel={onClose}
      title={`${agentName || intl.formatMessage({ id: 'collab.tabAvatars' })} · ${intl.formatMessage({ id: 'collab.tasks.title' })}`}
    >
      <div className="collab-tasks-toolbar">
        <Button
          size="small"
          icon={<ReloadOutlined />}
          onClick={() => void load()}
        >
          {intl.formatMessage({ id: 'collab.tasks.refresh' })}
        </Button>
      </div>
      {!bridge ? (
        <div className="collab-field-hint">
          {intl.formatMessage({ id: 'collab.tasks.desktopOnly' })}
        </div>
      ) : (
        <DataTable<DesktopBridgeTask>
          rowKey="taskId"
          size="small"
          loading={loading}
          dataSource={rows}
          scroll={{ y: TASK_TABLE_SCROLL_Y }}
          locale={{
            emptyText: intl.formatMessage({ id: 'collab.tasks.empty' }),
          }}
          columns={[
            {
              title: 'ID',
              dataIndex: 'taskId',
              width: 70,
            },
            {
              title: intl.formatMessage({ id: 'collab.tasks.thread' }),
              dataIndex: 'threadTitle',
              ellipsis: true,
              render: (value: string | undefined, task: DesktopBridgeTask) =>
                value || `#${task.threadId ?? '-'}`,
            },
            {
              title: intl.formatMessage({ id: 'collab.tasks.statusLabel' }),
              dataIndex: 'status',
              width: 140,
              render: (value: string) => (
                <TagPill tone={TASK_STATUS_TONES[value] || 'default'}>
                  {taskStatusLabel(intl, value)}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'collab.tasks.startedAt' }),
              dataIndex: 'startedAt',
              width: 160,
              render: (value?: number) =>
                value ? new Date(value).toLocaleString() : '-',
            },
            {
              title: intl.formatMessage({ id: 'collab.tasks.error' }),
              dataIndex: 'error',
              ellipsis: true,
            },
            {
              title: '',
              width: 70,
              render: (_value: unknown, task: DesktopBridgeTask) =>
                task.status === TASK_STATUS.RUNNING ? (
                  <Button
                    size="small"
                    danger
                    type="text"
                    onClick={() => void cancel(task.taskId)}
                  >
                    {intl.formatMessage({ id: 'collab.tasks.cancel' })}
                  </Button>
                ) : null,
            },
          ]}
        />
      )}
    </Modal>
  );
}
