import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Select } from 'antd';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { AddMembersModal } from '@/features/applications/AddMembersModal';
import { ApplicationsErrorState } from '@/features/applications/ErrorState';
import {
  APPLICATION_MEMBER_ROLE_OPTIONS,
  DEFAULT_MEMBER_ROLE,
  isSystemApplication,
  memberRoleLabelKey,
} from '@/features/applications/model';
import { applicationQueryKeys } from '@/features/applications/queryKeys';
import type {
  ApplicationMemberVO,
  ApplicationVO,
} from '@/features/applications/types';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { SYSTEM_APP_MEMBERS_MODAL_WIDTH } from '../constants';

interface SystemAppMembersModalProps {
  app: ApplicationVO | null;
  canManage: boolean;
  onClose: () => void;
}

export function SystemAppMembersModal({
  app,
  canManage,
  onClose,
}: SystemAppMembersModalProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [addOpen, setAddOpen] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);

  const appId = app?.id;
  const appName = app?.name || app?.nameKey || app?.appKey || '';
  const canMutate =
    canManage &&
    Boolean(app) &&
    !isSystemApplication(app) &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_MEMBER_MANAGE);

  const membersQuery = useQuery({
    queryKey: applicationQueryKeys.manageMembers(tenantId, appId),
    queryFn: () => applicationApi.manageMembers(appId as number),
    enabled: Boolean(appId),
  });
  const rolesQuery = useQuery({
    queryKey: applicationQueryKeys.memberRoles(tenantId),
    queryFn: () => applicationApi.memberRoles(),
    enabled: Boolean(appId),
  });

  const members = (membersQuery.data ?? []) as ApplicationMemberVO[];
  const roles = useMemo(
    () =>
      rolesQuery.data?.length
        ? rolesQuery.data
        : [...APPLICATION_MEMBER_ROLE_OPTIONS],
    [rolesQuery.data],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.manageMembers(tenantId, appId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.members(tenantId, appId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.managePrefix(tenantId),
    });
  };

  const changeRole = async (member: ApplicationMemberVO, nextRole: string) => {
    if (!appId) return;
    setUpdatingUserId(member.userId);
    try {
      await applicationApi.manageUpdateMember(appId, member.userId, nextRole);
      message.success(intl.formatMessage({ id: 'apps.memberSaved' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.actionFailed' })),
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const removeMember = (member: ApplicationMemberVO) => {
    if (!appId) return;
    const memberName =
      member.displayName || member.username || `#${member.userId}`;
    modal.confirm({
      title: intl.formatMessage({ id: 'apps.memberRemoveTitle' }),
      content: intl.formatMessage(
        { id: 'apps.memberRemoveDesc' },
        { name: memberName },
      ),
      okText: intl.formatMessage({ id: 'apps.confirm' }),
      cancelText: intl.formatMessage({ id: 'apps.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await applicationApi.manageRemoveMember(appId, member.userId);
          message.success(intl.formatMessage({ id: 'apps.memberRemoved' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'apps.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const roleOptions = roles.map((code) => ({
    value: code,
    label: intl.formatMessage({ id: memberRoleLabelKey(code) }),
  }));

  const renderMembers = () => {
    if (membersQuery.isError && !members.length) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            membersQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void membersQuery.refetch()}
        />
      );
    }
    return (
      <DataTable<ApplicationMemberVO>
        rowKey="id"
        loading={membersQuery.isLoading}
        dataSource={members}
        locale={{ emptyText: intl.formatMessage({ id: 'apps.memberEmpty' }) }}
        columns={[
          {
            title: intl.formatMessage({ id: 'common.name' }),
            dataIndex: 'displayName',
            render: (value: string | undefined, record: ApplicationMemberVO) =>
              value || record.username || `#${record.userId}`,
          },
          {
            title: intl.formatMessage({ id: 'apps.memberUsername' }),
            dataIndex: 'username',
            width: 160,
            render: (value: string | undefined) => value || '-',
          },
          {
            title: intl.formatMessage({ id: 'apps.memberRole' }),
            dataIndex: 'memberRole',
            width: 180,
            render: (value: string | undefined, record) =>
              canMutate ? (
                <Select
                  size="small"
                  style={{ width: 140 }}
                  value={value || DEFAULT_MEMBER_ROLE}
                  loading={updatingUserId === record.userId}
                  options={roleOptions}
                  onChange={(next: string) => void changeRole(record, next)}
                />
              ) : (
                <TagPill>
                  {intl.formatMessage({ id: memberRoleLabelKey(value) })}
                </TagPill>
              ),
          },
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 110,
            render: (_: unknown, record) =>
              canMutate ? (
                <Button
                  size="small"
                  danger
                  onClick={() => removeMember(record)}
                >
                  {intl.formatMessage({ id: 'common.delete' })}
                </Button>
              ) : null,
          },
        ]}
      />
    );
  };

  return (
    <>
      <Modal
        className="c-end-form-modal system-app-members-modal"
        open={Boolean(app)}
        title={intl.formatMessage(
          { id: 'apps.membersModalTitle' },
          { name: appName },
        )}
        onCancel={onClose}
        footer={null}
        width={SYSTEM_APP_MEMBERS_MODAL_WIDTH}
        destroyOnHidden
      >
        {isSystemApplication(app) ? (
          <div className="hint-banner">
            {intl.formatMessage({ id: 'apps.systemReadOnlyHint' })}
          </div>
        ) : !canMutate ? (
          <div className="hint-banner">
            {intl.formatMessage({ id: 'apps.memberReadOnlyHint' })}
          </div>
        ) : null}
        <div className="section-title">
          <span>{intl.formatMessage({ id: 'apps.members' })}</span>
          {canMutate ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setAddOpen(true)}
            >
              {intl.formatMessage({ id: 'apps.addMember' })}
            </Button>
          ) : null}
        </div>
        {renderMembers()}
      </Modal>

      {appId && canMutate ? (
        <AddMembersModal
          open={addOpen}
          appId={appId}
          roles={roles}
          existingUserIds={members.map((member) => member.userId)}
          onClose={() => setAddOpen(false)}
          onAdded={invalidate}
        />
      ) : null}
    </>
  );
}
