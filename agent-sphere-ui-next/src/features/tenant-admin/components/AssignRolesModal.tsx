import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Checkbox, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/api';
import { toErrorMessage } from '@/services/http';
import { TENANT_ADMIN_QUERY_KEYS } from '../tenantAdmin.constants';
import {
  type AdminRole,
  type AdminUser,
  EMPTY_VALUE,
  roleDisplayName,
  roleKey,
  roleSourceLabel,
} from '../tenantAdmin.models';
import { QueryFeedback } from './QueryFeedback';

interface AssignRolesModalProps {
  open: boolean;
  user: AdminUser | null;
  onClose: () => void;
}

export function AssignRolesModal({
  open,
  user,
  onClose,
}: AssignRolesModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const rolesQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES_ALL(tenantId),
    queryFn: () => adminApi.rolesList(),
    enabled: open,
  });

  const assignedQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.USER_ROLES(tenantId, user?.id),
    queryFn: () => (user ? adminApi.rolesByUser(user.id) : Promise.resolve([])),
    enabled: open && Boolean(user?.id),
  });

  useEffect(() => {
    if (!open) {
      setSelectedRoleIds([]);
      return;
    }
    if (!assignedQuery.data) return;
    const ids = (assignedQuery.data as AdminRole[])
      .map((role) => Number(role.id))
      .filter((id) => Number.isFinite(id));
    setSelectedRoleIds(Array.from(new Set(ids)));
  }, [open, assignedQuery.data]);

  const roles = (rolesQuery.data || []) as AdminRole[];
  const loading = rolesQuery.isLoading || assignedQuery.isLoading;
  const error = rolesQuery.error || assignedQuery.error;
  const userName = user?.displayName || user?.username || EMPTY_VALUE;

  const toggleRole = (roleId: number, checked: boolean) => {
    setSelectedRoleIds((prev) =>
      checked
        ? Array.from(new Set([...prev, roleId]))
        : prev.filter((id) => id !== roleId),
    );
  };

  const submit = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await adminApi.assignUserRoles(user.id, selectedRoleIds);
      message.success(
        intl.formatMessage({ id: 'tenantAdmin.members.rolesAssigned' }),
      );
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.USERS(tenantId),
      });
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.USER_ROLES(tenantId, user.id),
      });
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(tenantId),
      });
      onClose();
    } catch (submitError) {
      message.error(
        toErrorMessage(
          submitError,
          intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      className="c-end-form-modal assign-roles-modal"
      open={open}
      title={intl.formatMessage(
        { id: 'tenantAdmin.members.assignRolesTitle' },
        { name: userName },
      )}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
      cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
      width={560}
      destroyOnHidden
    >
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.members.assignRolesTip' })}
      </p>
      <QueryFeedback
        loading={loading}
        error={error}
        onRetry={() => {
          void rolesQuery.refetch();
          void assignedQuery.refetch();
        }}
      >
        {roles.length ? (
          <div className="tenant-admin-role-options">
            {roles.map((role, index) => {
              const source = roleSourceLabel(
                role,
                intl.formatMessage({ id: 'tenantAdmin.members.rolePlatform' }),
              );
              const checked = selectedRoleIds.includes(role.id);
              return (
                <Checkbox
                  key={roleKey(role, index)}
                  checked={checked}
                  onChange={(event) =>
                    toggleRole(role.id, event.target.checked)
                  }
                >
                  <span className="tenant-admin-role-option">
                    <strong>{roleDisplayName(role)}</strong>
                    {role.code ? (
                      <span className="faint">{role.code}</span>
                    ) : null}
                    {source ? (
                      <TagPill tone={role.platformRole ? 'purple' : 'default'}>
                        {source}
                      </TagPill>
                    ) : null}
                  </span>
                </Checkbox>
              );
            })}
          </div>
        ) : (
          <div className="empty-block">
            {intl.formatMessage({ id: 'tenantAdmin.members.noRoles' })}
          </div>
        )}
      </QueryFeedback>
    </Modal>
  );
}
