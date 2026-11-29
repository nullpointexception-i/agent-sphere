import { useIntl } from '@umijs/max';
import { App, Button, Drawer, Space, Table, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationRunVO,
  type ApplicationVO,
  applicationApi,
} from '@/services/agentSphere/application';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
}

export function RunsDrawer({ open, app, onClose }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [runs, setRuns] = useState<ApplicationRunVO[]>([]);
  const [loading, setLoading] = useState(false);
  const canOperate = useCan(PERM.applicationUpdate);
  const t = (id: string) => intl.formatMessage({ id });

  const load = () => {
    if (!app) return;
    setLoading(true);
    applicationApi
      .runs({ applicationId: app.id, page: 1, pageSize: 50 })
      .then((page) => setRuns(page.records ?? []))
      .catch(() => message.error(t('applications.loadFailed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open, app?.id]);

  const cancel = async (run: ApplicationRunVO) => {
    try {
      await applicationApi.cancelRun(run.id);
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const resume = async (run: ApplicationRunVO) => {
    try {
      await applicationApi.resumeRun(run.id);
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  return (
    <Drawer
      open={open}
      title={
        app ? `${app.name ?? app.appKey} · ${t('applications.run.title')}` : ''
      }
      size={960}
      onClose={onClose}
      destroyOnHidden
      extra={<Button onClick={load}>{t('applications.run.refresh')}</Button>}
    >
      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={runs}
        locale={{ emptyText: t('applications.run.empty') }}
        pagination={false}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 80 },
          {
            title: t('applications.run.status'),
            dataIndex: 'status',
            width: 140,
            render: (value: string) => <Tag>{value}</Tag>,
          },
          {
            title: t('applications.run.trigger'),
            dataIndex: 'triggerType',
            width: 110,
          },
          {
            title: t('applications.run.startedAt'),
            dataIndex: 'startedAt',
            width: 180,
          },
          {
            title: t('applications.run.finishedAt'),
            dataIndex: 'finishedAt',
            width: 180,
          },
          {
            title: t('applications.run.error'),
            dataIndex: 'errorMessage',
            ellipsis: true,
          },
          {
            title: '',
            width: 150,
            render: (_, run) => (
              <Space size={0}>
                {canOperate && run.status === 'WAITING_APPROVAL' ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => void resume(run)}
                  >
                    {t('applications.run.resume')}
                  </Button>
                ) : null}
                {canOperate &&
                ['QUEUED', 'RUNNING', 'WAITING_APPROVAL'].includes(
                  run.status,
                ) ? (
                  <Button
                    type="link"
                    size="small"
                    danger
                    onClick={() => void cancel(run)}
                  >
                    {t('applications.run.cancel')}
                  </Button>
                ) : null}
              </Space>
            ),
          },
        ]}
      />
    </Drawer>
  );
}
