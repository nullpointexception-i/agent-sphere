import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Drawer,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationMemberVO,
  type ApplicationVO,
  applicationManageApi,
} from '@/services/agentSphere/application';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
}

const ROLE_OPTIONS = ['MEMBER', 'ADMIN', 'OWNER'].map((value) => ({
  value,
  label: value,
}));

export function MembersDrawer({ open, app, onClose }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [members, setMembers] = useState<ApplicationMemberVO[]>([]);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);
  const [role, setRole] = useState('MEMBER');
  const canManage = useCan(PERM.applicationMemberManage);
  const t = (id: string) => intl.formatMessage({ id });

  const load = () => {
    if (!app) return;
    setLoading(true);
    applicationManageApi
      .members(app.id)
      .then(setMembers)
      .catch(() => message.error(t('applications.loadFailed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open, app?.id]);

  const add = async () => {
    if (!app || !userId) return;
    try {
      await applicationManageApi.addMember(app.id, userId, role);
      setUserId(null);
      message.success(t('applications.member.saved'));
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const changeRole = async (member: ApplicationMemberVO, next: string) => {
    if (!app) return;
    try {
      await applicationManageApi.updateMemberRole(app.id, member.userId, next);
      message.success(t('applications.member.saved'));
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  const remove = async (member: ApplicationMemberVO) => {
    if (!app) return;
    try {
      await applicationManageApi.removeMember(app.id, member.userId);
      load();
    } catch (error: any) {
      message.error(error?.message ?? t('applications.loadFailed'));
    }
  };

  return (
    <Drawer
      open={open}
      title={
        app
          ? `${app.name ?? app.appKey} · ${t('applications.member.title')}`
          : ''
      }
      size={720}
      onClose={onClose}
      destroyOnHidden
    >
      {canManage ? (
        <Space style={{ marginBottom: 16 }}>
          <InputNumber
            min={1}
            value={userId ?? undefined}
            placeholder={t('applications.member.userId')}
            onChange={(value) => setUserId(value ?? null)}
          />
          <Select
            value={role}
            options={ROLE_OPTIONS}
            onChange={setRole}
            style={{ width: 120 }}
          />
          <Button type="primary" onClick={() => void add()}>
            {t('applications.member.add')}
          </Button>
        </Space>
      ) : null}
      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={members}
        locale={{ emptyText: t('applications.member.empty') }}
        pagination={false}
        columns={[
          { title: 'ID', dataIndex: 'userId', width: 90 },
          {
            title: t('applications.member.userId'),
            dataIndex: 'displayName',
            render: (value: string | undefined, row) =>
              value ?? `#${row.userId}`,
          },
          {
            title: t('applications.member.role'),
            dataIndex: 'memberRole',
            width: 160,
            render: (value: string, row) =>
              canManage ? (
                <Select
                  size="small"
                  value={value ?? 'MEMBER'}
                  options={ROLE_OPTIONS}
                  onChange={(next: string) => void changeRole(row, next)}
                  style={{ width: 120 }}
                />
              ) : (
                <Tag>{value ?? 'MEMBER'}</Tag>
              ),
          },
          {
            title: '',
            width: 100,
            render: (_, row) =>
              canManage ? (
                <Popconfirm
                  title={t('applications.member.removeConfirm')}
                  onConfirm={() => void remove(row)}
                >
                  <Button type="link" size="small" danger>
                    {t('applications.delete')}
                  </Button>
                </Popconfirm>
              ) : null,
          },
        ]}
      />
    </Drawer>
  );
}
