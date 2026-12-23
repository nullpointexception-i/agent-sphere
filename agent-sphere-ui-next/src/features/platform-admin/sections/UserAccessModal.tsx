import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Checkbox, Modal, Select, Spin } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_KIND } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { EntityNameCell } from '../components/EntityNameCell';
import { StatusTag } from '../components/StatusTag';
import {
  DEFAULT_TENANT_VISIBILITY,
  MODAL_WIDTH_WIDE,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
  TENANT_VISIBILITY_LABEL_KEYS,
  TENANT_VISIBILITY_OPTIONS,
} from '../constants';
import type { AdminUser, Role, Tenant, UserTenantAssignment } from '../types';
import { roleDisplayName } from '../utils';

interface TenantDraftRow {
  tenantId: number;
  tenantName: string;
  tenantCode?: string | null;
  tenantStatus?: string | null;
  manageable: boolean;
  assigned: boolean;
  visibility: string;
  isCurrent: boolean;
}

interface UserAccessModalProps {
  user: AdminUser | null;
  onClose: () => void;
}

export function UserAccessModal({ user, onClose }: UserAccessModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [tenantRows, setTenantRows] = useState<TenantDraftRow[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const canReadTenants = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_TENANT_READ,
  );
  const canReadRoles = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ);
  const canAssignTenants =
    canReadTenants &&
    hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_ASSIGN);
  const canAssignRoles =
    canReadRoles && hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_ASSIGN);
  const canAssign = canAssignTenants || canAssignRoles;
  const userId = user?.id;

  const assignmentsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.USER_TENANT_ASSIGNMENTS,
      userId,
    ),
    queryFn: () => adminApi.userTenantAssignments(userId as number),
    enabled: Boolean(userId),
  });
  const tenantsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.TENANTS,
    ),
    queryFn: () => adminApi.tenantsList(),
    enabled: Boolean(userId) && canReadTenants,
  });
  const rolesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.ROLES,
      'all',
    ),
    queryFn: () => adminApi.rolesList(),
    enabled: Boolean(userId) && canReadRoles,
  });
  const rolesByUserQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.USER_ROLES,
      userId,
    ),
    queryFn: () => adminApi.rolesByUser(userId as number),
    enabled: Boolean(userId) && canReadRoles,
  });

  useEffect(() => {
    if (!userId) {
      setTenantRows([]);
      setSelectedRoleIds([]);
      return;
    }
    const assignments = (assignmentsQuery.data || []) as UserTenantAssignment[];
    const existing = new Map(assignments.map((item) => [item.tenantId, item]));
    const rows = new Map<number, TenantDraftRow>();
    ((tenantsQuery.data || []) as Tenant[]).forEach((tenant) => {
      const assignment = existing.get(tenant.id);
      rows.set(tenant.id, {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantCode: tenant.code,
        tenantStatus: tenant.status,
        manageable: tenant.manageable !== false,
        assigned: Boolean(assignment),
        visibility: assignment?.visibility || DEFAULT_TENANT_VISIBILITY,
        isCurrent: Boolean(assignment?.isCurrent),
      });
    });
    assignments.forEach((assignment) => {
      if (rows.has(assignment.tenantId)) return;
      rows.set(assignment.tenantId, {
        tenantId: assignment.tenantId,
        tenantName: assignment.tenantName || String(assignment.tenantId),
        tenantCode: assignment.tenantCode,
        tenantStatus: assignment.tenantStatus,
        manageable: assignment.manageable !== false,
        assigned: true,
        visibility: assignment.visibility || DEFAULT_TENANT_VISIBILITY,
        isCurrent: Boolean(assignment.isCurrent),
      });
    });
    setTenantRows(Array.from(rows.values()));
  }, [assignmentsQuery.data, tenantsQuery.data, userId]);

  useEffect(() => {
    if (!userId || !canReadRoles) return;
    const assigned = (rolesByUserQuery.data || []) as Role[];
    setSelectedRoleIds(assigned.map((role) => role.id));
  }, [canReadRoles, rolesByUserQuery.data, userId]);

  const roleOptions = useMemo(() => {
    const merged = new Map<number, Role>();
    for (const role of (rolesQuery.data || []) as Role[]) {
      merged.set(role.id, role);
    }
    for (const role of (rolesByUserQuery.data || []) as Role[]) {
      if (!merged.has(role.id)) merged.set(role.id, role);
    }
    return Array.from(merged.values());
  }, [rolesByUserQuery.data, rolesQuery.data]);

  const roleGroups = useMemo(() => {
    const tenants = (tenantsQuery.data || []) as Tenant[];
    const byId = new Map(tenants.map((item) => [item.id, item]));
    const groups = new Map<
      string,
      { key: string; label: string; roles: Role[] }
    >();
    for (const role of roleOptions) {
      let key = 'platform';
      let label = intl.formatMessage({
        id: 'platformAdmin.user.roleGroupPlatform',
      });
      if (!role.platformRole && role.tenantId != null) {
        const node = byId.get(role.tenantId);
        let enterprise = node;
        if (node?.tenantKind === TENANT_KIND.ORGANIZATION) {
          enterprise = node.rootEnterpriseId
            ? byId.get(node.rootEnterpriseId)
            : node;
        }
        if (enterprise) {
          key = `enterprise-${enterprise.id}`;
          label = intl.formatMessage(
            { id: 'platformAdmin.user.roleGroupEnterprise' },
            { name: enterprise.name },
          );
        } else {
          key = `tenant-${role.tenantId}`;
          label = intl.formatMessage(
            { id: 'platformAdmin.user.roleGroupEnterprise' },
            { name: role.tenantName || String(role.tenantId) },
          );
        }
      }
      if (!groups.has(key)) {
        groups.set(key, { key, label, roles: [] });
      }
      groups.get(key)?.roles.push(role);
    }
    return Array.from(groups.values());
  }, [intl, roleOptions, tenantsQuery.data]);

  const updateRow = (tenantId: number, patch: Partial<TenantDraftRow>) => {
    setTenantRows((previous) =>
      previous.map((row) =>
        row.tenantId === tenantId ? { ...row, ...patch } : row,
      ),
    );
  };

  const setCurrentTenant = (tenantId: number, isCurrent: boolean) => {
    setTenantRows((previous) =>
      previous.map((row) => {
        if (row.tenantId === tenantId) return { ...row, isCurrent };
        return isCurrent ? { ...row, isCurrent: false } : row;
      }),
    );
  };

  const toggleRole = (roleId: number, checked: boolean) => {
    setSelectedRoleIds((previous) =>
      checked
        ? Array.from(new Set([...previous, roleId]))
        : previous.filter((id) => id !== roleId),
    );
  };

  const submit = async () => {
    if (!userId) return;
    setSaving(true);
    try {
      if (canAssignTenants) {
        const assignments = tenantRows
          .filter((row) => row.assigned && row.manageable)
          .map((row) => ({
            tenantId: row.tenantId,
            visibility: row.visibility,
            isCurrent: row.isCurrent,
          }));
        await adminApi.assignTenants(userId, assignments);
      }
      if (canAssignRoles) {
        await adminApi.assignUserRoles(userId, selectedRoleIds);
      }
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

  const tenantsLoading = assignmentsQuery.isLoading || tenantsQuery.isLoading;
  const rolesLoading =
    rolesQuery.isLoading ||
    rolesByUserQuery.isLoading ||
    rolesByUserQuery.isFetching;

  return (
    <Modal
      className="c-end-form-modal user-access-modal"
      open={Boolean(user)}
      title={intl.formatMessage(
        { id: 'platformAdmin.user.accessTitle' },
        { name: user?.displayName || user?.username || '' },
      )}
      onCancel={onClose}
      width={MODAL_WIDTH_WIDE}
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
          {intl.formatMessage({ id: 'platformAdmin.user.accessReadonlyHint' })}
        </div>
      ) : null}

      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'platformAdmin.user.tenantsSection' })}
        </span>
      </div>
      {!canReadTenants ? (
        <div className="hint-banner">
          {intl.formatMessage({ id: 'platformAdmin.user.noTenantPermission' })}
        </div>
      ) : (
        <DataTable
          rowKey="tenantId"
          loading={tenantsLoading}
          dataSource={tenantRows}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'platformAdmin.user.tenant' }),
              dataIndex: 'tenantName',
              render: (_: unknown, row: TenantDraftRow) => (
                <EntityNameCell
                  title={row.tenantName}
                  subtitle={row.tenantCode}
                  extra={
                    row.manageable ? (
                      <StatusTag status={row.tenantStatus} />
                    ) : (
                      <TagPill tone="amber">
                        {intl.formatMessage({
                          id: 'platformAdmin.user.outsideScope',
                        })}
                      </TagPill>
                    )
                  }
                />
              ),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.user.assigned' }),
              dataIndex: 'assigned',
              width: 90,
              render: (_: unknown, row: TenantDraftRow) => (
                <Checkbox
                  checked={row.assigned}
                  disabled={!canAssignTenants || !row.manageable}
                  onChange={(event) =>
                    updateRow(row.tenantId, {
                      assigned: event.target.checked,
                      isCurrent: event.target.checked ? row.isCurrent : false,
                    })
                  }
                />
              ),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.user.visibility',
              }),
              dataIndex: 'visibility',
              width: 180,
              render: (_: unknown, row: TenantDraftRow) => (
                <Select
                  size="small"
                  style={{ width: 150 }}
                  value={row.visibility}
                  disabled={
                    !canAssignTenants || !row.manageable || !row.assigned
                  }
                  options={TENANT_VISIBILITY_OPTIONS.map((item) => ({
                    value: item,
                    label: intl.formatMessage({
                      id: TENANT_VISIBILITY_LABEL_KEYS[item],
                    }),
                  }))}
                  onChange={(value) =>
                    updateRow(row.tenantId, { visibility: value })
                  }
                />
              ),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.user.current' }),
              dataIndex: 'isCurrent',
              width: 90,
              render: (_: unknown, row: TenantDraftRow) => (
                <Checkbox
                  checked={row.isCurrent}
                  disabled={
                    !canAssignTenants || !row.manageable || !row.assigned
                  }
                  onChange={(event) =>
                    setCurrentTenant(row.tenantId, event.target.checked)
                  }
                />
              ),
            },
          ]}
        />
      )}

      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'platformAdmin.user.rolesSection' })}
        </span>
      </div>
      {!canReadRoles ? (
        <div className="hint-banner">
          {intl.formatMessage({ id: 'platformAdmin.user.noRolePermission' })}
        </div>
      ) : rolesLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : roleOptions.length ? (
        <div className="color-card soft platform-admin-check-list">
          {roleGroups.map((group) => (
            <div key={group.key}>
              <div className="section-title">
                <span>{group.label}</span>
              </div>
              {group.roles.map((role) => (
                <div className="platform-admin-check-row" key={role.id}>
                  <Checkbox
                    checked={selectedRoleIds.includes(role.id)}
                    disabled={!canAssignRoles}
                    onChange={(event) =>
                      toggleRole(role.id, event.target.checked)
                    }
                  />
                  <span>
                    <strong>{roleDisplayName(role)}</strong>{' '}
                    <span className="faint">
                      {[role.code, role.tenantName].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'common.empty' })}
        </div>
      )}
    </Modal>
  );
}
