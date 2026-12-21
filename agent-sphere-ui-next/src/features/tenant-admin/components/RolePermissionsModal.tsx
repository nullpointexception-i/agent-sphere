import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Modal, Tree } from 'antd';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/api';
import { toErrorMessage } from '@/services/http';
import { TENANT_ADMIN_QUERY_KEYS } from '../tenantAdmin.constants';
import {
  type AdminRole,
  collectAssignableLeafIds,
  collectAssignedLeafIds,
  normalizeLeafPermissionIds,
  type PermissionNode,
  roleDisplayName,
} from '../tenantAdmin.models';
import { QueryFeedback } from './QueryFeedback';

interface RolePermissionsModalProps {
  role: AdminRole | null;
  onClose: () => void;
}

interface PermissionTreeNode {
  key: number;
  title: ReactNode;
  children?: PermissionTreeNode[];
}

function toPermissionTreeData(nodes: PermissionNode[]): PermissionTreeNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: (
      <span className="tenant-admin-permission-title">
        <span>{node.name || node.code || `#${node.id}`}</span>
        {node.code ? <span className="faint">{node.code}</span> : null}
      </span>
    ),
    children: node.children?.length
      ? toPermissionTreeData(node.children)
      : undefined,
  }));
}

export function RolePermissionsModal({
  role,
  onClose,
}: RolePermissionsModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const treeQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ROLE_PERMISSIONS(tenantId, role?.id),
    queryFn: () =>
      role ? adminApi.permissionsByRole(role.id) : Promise.resolve([]),
    enabled: Boolean(role?.id),
  });

  const tree = useMemo(
    () => (treeQuery.data || []) as PermissionNode[],
    [treeQuery.data],
  );
  const treeData = useMemo(() => toPermissionTreeData(tree), [tree]);
  const assignableIds = useMemo(
    () => new Set(collectAssignableLeafIds(tree)),
    [tree],
  );

  useEffect(() => {
    if (!role) {
      setCheckedIds([]);
      return;
    }
    if (!treeQuery.data) return;
    setCheckedIds(collectAssignedLeafIds(tree));
  }, [role, tree, treeQuery.data]);

  const submit = async () => {
    if (!role) return;
    setSaving(true);
    try {
      const permissionIds = checkedIds.filter((id) => assignableIds.has(id));
      await adminApi.assignRolePermissions(role.id, permissionIds);
      message.success(
        intl.formatMessage({ id: 'tenantAdmin.roles.permissionsSaved' }),
      );
      void queryClient.invalidateQueries({
        queryKey: TENANT_ADMIN_QUERY_KEYS.ROLE_PERMISSIONS(tenantId, role.id),
      });
      onClose();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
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
        { id: 'tenantAdmin.roles.permissionsTitle' },
        { name: role ? roleDisplayName(role) : '' },
      )}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText={intl.formatMessage({ id: 'tenantAdmin.action.save' })}
      cancelText={intl.formatMessage({ id: 'tenantAdmin.action.cancel' })}
      okButtonProps={{ disabled: !tree.length }}
      width={600}
      destroyOnHidden
    >
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.roles.permissionsTip' })}
      </p>
      <QueryFeedback
        loading={treeQuery.isLoading}
        error={treeQuery.error}
        onRetry={() => void treeQuery.refetch()}
      >
        {tree.length ? (
          <div className="tenant-admin-permission-tree">
            <Tree
              checkable
              selectable={false}
              defaultExpandAll
              treeData={treeData}
              checkedKeys={checkedIds}
              onCheck={(checked) => {
                const keys = Array.isArray(checked) ? checked : checked.checked;
                setCheckedIds(normalizeLeafPermissionIds(keys, assignableIds));
              }}
            />
          </div>
        ) : (
          <div className="empty-block">
            {intl.formatMessage({ id: 'tenantAdmin.roles.permissionsEmpty' })}
          </div>
        )}
      </QueryFeedback>
    </Modal>
  );
}
