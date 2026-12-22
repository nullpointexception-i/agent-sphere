import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { PAGINATION } from '@/constants/pagination';
import {
  CAPABILITY_LABEL_KEYS,
  CAPABILITY_TYPE,
  CAPABILITY_TYPES,
  type CapabilityType,
  type HubScopeKind,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { isSuperAdminUser } from '@/services/auth';
import { toErrorMessage } from '@/services/http';
import {
  CAPABILITY_EMPTY_KEYS,
  CAPABILITY_PERMISSIONS,
  hasCapabilityPermission,
} from './capabilities/capabilities.constants';
import { CapabilityEditorModal } from './capabilities/CapabilityEditorModal';
import { CapabilityPublishModal } from './capabilities/CapabilityPublishModal';
import { McpToolsModal } from './capabilities/McpToolsModal';
import {
  type CapabilityRecord,
  capabilityPublishStatePrefix,
  getCapabilityRecordLabel,
  isPlatformAdminContext,
  nextCapabilityStatus,
  resolvePublishTargets,
  supportsPublish,
} from './capabilities/model';
import { useCapabilityColumns } from './capabilities/useCapabilityColumns';

export function CapabilitiesSettings() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user, permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [category, setCategory] = useState<CapabilityType>(CAPABILITY_TYPE.MCP);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CapabilityRecord | null>(null);
  const [editorType, setEditorType] = useState<CapabilityType>(
    CAPABILITY_TYPE.MCP,
  );
  const [testingMcpId, setTestingMcpId] = useState<number | null>(null);
  const [togglingAutoUpdateId, setTogglingAutoUpdateId] = useState<
    number | null
  >(null);
  const [toolsTarget, setToolsTarget] = useState<CapabilityRecord | null>(null);
  const [publishRecord, setPublishRecord] = useState<CapabilityRecord | null>(
    null,
  );

  const isBuiltin = category === CAPABILITY_TYPE.BUILTIN;
  const listQuery = useQuery({
    queryKey: settingsQueryKeys.capabilities(tenantId, category, page, keyword),
    queryFn: () => {
      const params = {
        page,
        size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
        keyword: keyword || undefined,
      };
      if (category === CAPABILITY_TYPE.MCP) {
        return capabilityApi.mcpPage(params);
      }
      if (category === CAPABILITY_TYPE.SKILL) {
        return capabilityApi.skillPage(params);
      }
      if (category === CAPABILITY_TYPE.CLI) {
        return capabilityApi.cliPage(params);
      }
      return Promise.resolve({ records: [], total: 0 });
    },
    enabled: !isBuiltin,
  });
  const builtinQuery = useQuery({
    queryKey: settingsQueryKeys.builtin(tenantId, page),
    queryFn: () =>
      capabilityApi.builtinPage({
        page,
        size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
      }),
    enabled: isBuiltin,
  });

  const rows = (isBuiltin
    ? builtinQuery.data?.records || []
    : listQuery.data?.records || []) as CapabilityRecord[];
  const loading = isBuiltin ? builtinQuery.isLoading : listQuery.isLoading;
  const total = isBuiltin
    ? builtinQuery.data?.total || 0
    : listQuery.data?.total || 0;

  const typePermissions = CAPABILITY_PERMISSIONS[category];
  const canCreate = hasCapabilityPermission(
    permissions,
    typePermissions.create,
  );
  const canUpdate = hasCapabilityPermission(
    permissions,
    typePermissions.update,
  );
  const canDelete = hasCapabilityPermission(
    permissions,
    typePermissions.remove,
  );
  const canTestMcp =
    Boolean(typePermissions.test) &&
    hasCapabilityPermission(permissions, typePermissions.test);
  const canPublish =
    Boolean(typePermissions.publish) &&
    hasCapabilityPermission(permissions, typePermissions.publish);

  const platformAdmin = isPlatformAdminContext({
    superAdmin: isSuperAdminUser(user),
    isPlatformTenant: orgContext.isPlatform,
    hasPublishPermission: canPublish,
  });
  const publishTargets = useMemo<HubScopeKind[]>(
    () =>
      resolvePublishTargets({
        isPlatform: orgContext.isPlatform,
        isPlatformAdmin: platformAdmin,
      }),
    [orgContext.isPlatform, platformAdmin],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.capabilitiesPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.hubPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: capabilityPublishStatePrefix(tenantId),
    });
  };

  const runAction = async (
    action: () => Promise<unknown>,
    successKey: string,
  ) => {
    try {
      await action();
      message.success(intl.formatMessage({ id: successKey }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    }
  };

  const openEditor = (type: CapabilityType, record?: CapabilityRecord) => {
    setEditorType(type);
    setEditing(record || null);
    setEditorOpen(true);
  };

  const removeItem = (record: CapabilityRecord) => {
    if (isBuiltin || record.id == null) return;
    modal.confirm({
      title: intl.formatMessage({ id: 'settings.deleteCapabilityTitle' }),
      content: intl.formatMessage(
        { id: 'settings.deleteCapabilityDesc' },
        { name: getCapabilityRecordLabel(record) },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const id = Number(record.id);
          if (category === CAPABILITY_TYPE.MCP) {
            await capabilityApi.mcpDelete(id);
          } else if (category === CAPABILITY_TYPE.SKILL) {
            await capabilityApi.skillDelete(id);
          } else {
            await capabilityApi.cliDelete(id);
          }
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'settings.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const testMcpConnection = async (record: CapabilityRecord) => {
    if (testingMcpId != null || record.id == null) return;
    const id = Number(record.id);
    setTestingMcpId(id);
    try {
      const result = await capabilityApi.mcpTest(id);
      if (result?.ok) {
        message.success(
          intl.formatMessage(
            { id: 'capabilities.testSuccessWithTools' },
            { count: Number(result?.toolCount || 0) },
          ),
        );
      } else {
        message.error(
          result?.message ||
            intl.formatMessage({ id: 'capabilities.testFailed' }),
        );
      }
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'capabilities.testFailed' }),
        ),
      );
    } finally {
      setTestingMcpId(null);
    }
  };

  const toggleStatus = async (record: CapabilityRecord) => {
    if (record.id == null) return;
    const id = Number(record.id);
    const nextStatus = nextCapabilityStatus(record.status);
    if (category === CAPABILITY_TYPE.SKILL) {
      await runAction(
        () => capabilityApi.skillUpdateStatus(id, nextStatus),
        'capabilities.statusUpdated',
      );
      return;
    }
    if (category === CAPABILITY_TYPE.CLI) {
      await runAction(
        () => capabilityApi.cliUpdateStatus(id, nextStatus),
        'capabilities.statusUpdated',
      );
    }
  };

  const toggleAutoUpdate = async (
    record: CapabilityRecord,
    enabled: boolean,
  ) => {
    if (togglingAutoUpdateId != null || record.id == null) return;
    if (category === CAPABILITY_TYPE.BUILTIN) return;
    const id = Number(record.id);
    setTogglingAutoUpdateId(id);
    try {
      if (category === CAPABILITY_TYPE.MCP) {
        await capabilityApi.mcpSetAutoUpdate(id, enabled);
      } else if (category === CAPABILITY_TYPE.SKILL) {
        await capabilityApi.skillSetAutoUpdate(id, enabled);
      } else {
        await capabilityApi.cliSetAutoUpdate(id, enabled);
      }
      message.success(
        intl.formatMessage({ id: 'capabilities.autoUpdateUpdated' }),
      );
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    } finally {
      setTogglingAutoUpdateId(null);
    }
  };

  const openPublishModal = (record: CapabilityRecord) => {
    if (!supportsPublish(category)) return;
    if (!canPublish) {
      message.error(
        intl.formatMessage({ id: 'capabilities.publishNoPermission' }),
      );
      return;
    }
    if (publishTargets.length === 0) {
      message.error(intl.formatMessage({ id: 'capabilities.publishNoTarget' }));
      return;
    }
    setPublishRecord(record);
  };

  const withdrawShared = (record: CapabilityRecord) => {
    if (!canPublish) {
      message.error(
        intl.formatMessage({ id: 'capabilities.publishNoPermission' }),
      );
      return;
    }
    if (record.id == null) return;
    modal.confirm({
      title: intl.formatMessage({ id: 'capabilities.withdraw' }),
      content: intl.formatMessage(
        { id: 'capabilities.withdrawConfirm' },
        { name: getCapabilityRecordLabel(record) },
      ),
      okButtonProps: { danger: true },
      onOk: () =>
        runAction(
          () => {
            const id = Number(record.id);
            if (category === CAPABILITY_TYPE.MCP) {
              return capabilityApi.mcpWithdraw(id);
            }
            if (category === CAPABILITY_TYPE.SKILL) {
              return capabilityApi.skillWithdraw(id);
            }
            return capabilityApi.cliWithdraw(id);
          },
          'capabilities.withdrawSuccess',
        ),
    });
  };

  const openTools = (record: CapabilityRecord) => {
    setToolsTarget(record);
  };

  const columns = useCapabilityColumns({
    type: category,
    canUpdate,
    canDelete,
    canTestMcp,
    canPublish,
    testingMcpId,
    togglingAutoUpdateId,
    onTest: (record) => void testMcpConnection(record),
    onOpenTools: openTools,
    onToggleStatus: (record) => void toggleStatus(record),
    onToggleAutoUpdate: (record, enabled) =>
      void toggleAutoUpdate(record, enabled),
    onPublish: openPublishModal,
    onWithdraw: withdrawShared,
    onEdit: (record) => openEditor(category, record),
    onDelete: removeItem,
  });

  const tableScrollX = useMemo(
    () =>
      (columns || []).reduce(
        (total, column) =>
          total + (typeof column.width === 'number' ? column.width : 0),
        0,
      ),
    [columns],
  );

  const switchCategory = (next: CapabilityType) => {
    setCategory(next);
    setPage(PAGINATION.DEFAULT_PAGE);
    setKeyword('');
    setPublishRecord(null);
    setEditorOpen(false);
    setToolsTarget(null);
  };

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.capabilities' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.capabilitiesDesc' })}</p>
        <div className="section-title">
          <div className="pill-tabs">
            {CAPABILITY_TYPES.map((item) => (
              <button
                key={item}
                type="button"
                className={category === item ? 'active' : ''}
                onClick={() => switchCategory(item)}
              >
                {intl.formatMessage({ id: CAPABILITY_LABEL_KEYS[item] })}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            {!isBuiltin ? (
              <Input.Search
                size="small"
                allowClear
                style={{ width: 180 }}
                placeholder={intl.formatMessage({ id: 'common.search' })}
                onSearch={(value) => {
                  setKeyword(value.trim());
                  setPage(PAGINATION.DEFAULT_PAGE);
                }}
              />
            ) : null}
            {canCreate && !isBuiltin ? (
              <Button
                size="small"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openEditor(category)}
              >
                {intl.formatMessage({ id: 'common.create' })}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="hint-banner">
        {intl.formatMessage({
          id: isBuiltin
            ? 'capabilities.builtinReadOnly'
            : 'capabilities.personalScopeHint',
        })}
      </div>
      <DataTable
        className="capability-table"
        tableLayout="fixed"
        rowKey={(record: CapabilityRecord) =>
          String(record.id ?? record.name)
        }
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: tableScrollX }}
        locale={{
          emptyText: intl.formatMessage({ id: CAPABILITY_EMPTY_KEYS[category] }),
        }}
      />
      <BackendPagination
        page={page}
        pageSize={PAGINATION.SETTINGS_LIST_PAGE_SIZE}
        total={total}
        onChange={(next) => setPage(next)}
      />

      <CapabilityEditorModal
        open={editorOpen}
        type={editorType}
        record={editing}
        onCancel={() => setEditorOpen(false)}
        onSaved={() => {
          setEditorOpen(false);
          invalidate();
        }}
      />

      <McpToolsModal
        target={toolsTarget}
        onClose={() => setToolsTarget(null)}
      />

      <CapabilityPublishModal
        open={Boolean(publishRecord)}
        type={category}
        record={publishRecord}
        targets={publishTargets}
        canPublish={canPublish}
        onCancel={() => setPublishRecord(null)}
        onPublished={() => {
          setPublishRecord(null);
          invalidate();
        }}
      />
    </>
  );
}
