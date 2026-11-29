import { PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Drawer,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { PERM } from '@/constants/permissions';
import { useCan } from '@/hooks/usePermission';
import {
  type ApplicationMemberVO,
  type ApplicationVO,
  applicationManageApi,
} from '@/services/agentSphere/application';
import { AddMembersModal } from './AddMembersModal';

interface Props {
  open: boolean;
  app: ApplicationVO | null;
  onClose: () => void;
}

const FALLBACK_ROLES = ['OWNER', 'ADMIN', 'MEMBER'];

export function MembersDrawer({ open, app, onClose }: Props) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [members, setMembers] = useState<ApplicationMemberVO[]>([]);
  const [roles, setRoles] = useState<string[]>(FALLBACK_ROLES);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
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
    if (!open) return;
    load();
    applicationManageApi
      .memberRoles()
      .then((items) => {
        if (Array.isArray(items) && items.length) setRoles(items);
      })
      .catch(() => {
        setRoles(FALLBACK_ROLES);
      });
  }, [open, app?.id]);

  const roleOptions = useMemo(
    () =>
      roles.map((code) => ({
        value: code,
        label: t(`applications.member.role.${code}`),
      })),
    [roles],
  );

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
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setAddOpen(true)}
          >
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
          {
            title: t('applications.member.name'),
            dataIndex: 'displayName',
            render: (value: string | undefined, row) =>
              value ?? `#${row.userId}`,
          },
          {
            title: t('applications.member.username'),
            dataIndex: 'username',
            width: 150,
            render: (value: string | undefined) => value || '-',
          },
          {
            title: t('applications.member.role'),
            dataIndex: 'memberRole',
            width: 170,
            render: (value: string, row) =>
              canManage ? (
                <Select
                  size="small"
                  value={value ?? 'MEMBER'}
                  options={roleOptions}
                  onChange={(next: string) => void changeRole(row, next)}
                  style={{ width: 130 }}
                />
              ) : (
                <Tag>{t(`applications.member.role.${value ?? 'MEMBER'}`)}</Tag>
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
      {app ? (
        <AddMembersModal
          open={addOpen}
          app={app}
          roles={roles}
          existingUserIds={members.map((member) => member.userId)}
          onClose={() => setAddOpen(false)}
          onAdded={load}
        />
      ) : null}
    </Drawer>
  );
}
