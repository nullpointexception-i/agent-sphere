import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Modal, Spin, Tree } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import {
  MODAL_WIDTH_MEDIUM,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
} from '../constants';
import type { PermissionNode, Role } from '../types';

interface RolePermissionsModalProps {
  role: Role | null;
  onClose: () => void;
}

function collectAssigned(nodes: PermissionNode[]): number[] {
  return nodes.flatMap((node) => [
    ...(node.assigned ? [node.id] : []),
    ...collectAssigned(node.children || []),
  ]);
}

export function RolePermissionsModal({
  role,
  onClose,
}: RolePermissionsModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [checkedKeys, setCheckedKeys] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const canAssign = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_ASSIGN);

  const permissionsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.ROLE_PERMISSIONS,
      role?.id,
    ),
    queryFn: () => adminApi.permissionsByRole(role?.id as number),
    enabled: Boolean(role?.id),
  });

  useEffect(() => {
    if (!role) {
      setCheckedKeys([]);
      return;
    }
    setCheckedKeys(
      collectAssigned((permissionsQuery.data || []) as PermissionNode[]),
    );
  }, [permissionsQuery.data, role]);

  const treeData = useMemo(() => {
    const mapNodes = (nodes: PermissionNode[]): any[] =>
      nodes.map((node) => ({
        key: node.id,
        title: (
          <span className="platform-admin-perm-node">
            <span>{node.name}</span>
            <span className="perm-code">{node.code}</span>
          </span>
        ),
        children: node.children?.length ? mapNodes(node.children) : undefined,
      }));
    return mapNodes((permissionsQuery.data || []) as PermissionNode[]);
  }, [permissionsQuery.data]);

  const submit = async () => {
    if (!role) return;
    setSaving(true);
    try {
      await adminApi.assignRolePermissions(role.id, checkedKeys.map(Number));
      message.success(intl.formatMessage({ id: 'platformAdmin.saved' }));
      void queryClient.invalidateQueries({
        queryKey: platformAdminQueryKey(tenantId),
      });
      onClose();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'platformAdmin.saveFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(role)}
      title={intl.formatMessage(
        { id: 'platformAdmin.role.permissionsTitle' },
        { name: role ? role.name || role.code : '' },
      )}
      onCancel={onClose}
      width={MODAL_WIDTH_MEDIUM}
      destroyOnHidden
      footer={
        <div className="inline-actions">
          <Button onClick={onClose}>
            {intl.formatMessage({ id: 'common.close' })}
          </Button>
          {canAssign ? (
            <Button
              type="primary"
              loading={saving}
              onClick={() => void submit()}
            >
              {intl.formatMessage({ id: 'platformAdmin.save' })}
            </Button>
          ) : null}
        </div>
      }
    >
      {!canAssign ? (
        <div className="hint-banner">
          {intl.formatMessage({
            id: 'platformAdmin.role.permissionsReadonlyHint',
          })}
        </div>
      ) : null}
      {permissionsQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : treeData.length ? (
        <div className="platform-admin-tree">
          <Tree
            checkable={canAssign}
            defaultExpandAll
            selectable={false}
            checkedKeys={checkedKeys}
            treeData={treeData}
            onCheck={(keys) => {
              if (Array.isArray(keys)) {
                setCheckedKeys(keys.map(Number));
              } else {
                setCheckedKeys((keys.checked || []).map(Number));
              }
            }}
          />
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'common.empty' })}
        </div>
      )}
    </Modal>
  );
}
