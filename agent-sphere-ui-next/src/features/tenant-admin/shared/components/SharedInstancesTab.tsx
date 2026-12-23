import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, type TableProps } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { COMMON_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { InstanceBindingModal } from '@/features/instances/components/InstanceBindingModal';
import {
  InstanceDetailDrawer,
  type InstanceDetailTab,
} from '@/features/instances/components/InstanceDetailDrawer';
import {
  INSTANCE_ROLE,
  SHARED_INSTANCE_SCOPE,
} from '@/features/instances/constants';
import {
  filterAssistantInstances,
  isTaskBoundInstance,
  resolveRouteById,
  resolveSharedEnterpriseName,
} from '@/features/instances/model';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { QueryFeedback } from '../../components/QueryFeedback';
import {
  buildSharedInstancePayload,
  canViewSharedInstances,
  isBuiltinSharedInstanceRole,
  isInheritedEnterpriseScope,
  isSharedResourceReadOnly,
  resolveSharedInstancePermissions,
  sharedInstanceRoleLabelKey,
} from '../sharedResourcesModel';
import { SharedInstanceEditorModal } from './SharedInstanceEditorModal';

const SHARED_INSTANCE_TABLE_COLUMN_WIDTHS = {
  name: 240,
  scope: 210,
  modelRoute: 220,
  status: 110,
  actions: 240,
} as const;
const SHARED_INSTANCE_TABLE_SCROLL_X = Object.values(
  SHARED_INSTANCE_TABLE_COLUMN_WIDTHS,
).reduce((total, width) => total + width, 0);

export function SharedInstancesTab() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const readOnly = isSharedResourceReadOnly(orgContext);
  const canView = canViewSharedInstances(permissions, orgContext);
  const perms = resolveSharedInstancePermissions(permissions, orgContext);

  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [bindingTarget, setBindingTarget] = useState<any>(null);
  const [detailTarget, setDetailTarget] = useState<{
    record: any;
    tab: InstanceDetailTab;
    readonly: boolean;
  } | null>(null);

  useEffect(() => {
    setPage(PAGINATION.DEFAULT_PAGE);
    setKeyword('');
    setEditorOpen(false);
    setEditing(null);
    setBindingTarget(null);
    setDetailTarget(null);
  }, [tenantId]);

  useEffect(() => {
    if (readOnly) {
      setEditorOpen(false);
      setEditing(null);
      setBindingTarget(null);
    }
  }, [readOnly]);

  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.sharedPage(
      tenantId,
      SHARED_INSTANCE_SCOPE,
      page,
      keyword,
    ),
    queryFn: ({ signal }) =>
      instanceApi.page(
        {
          page,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          scope: SHARED_INSTANCE_SCOPE,
          keyword: keyword || undefined,
        },
        { signal },
      ),
    enabled: canView && !orgContext.isLoading,
  });

  const routesQuery = useQuery({
    queryKey: instanceQueryKeys.modelRoutes(tenantId, SHARED_INSTANCE_SCOPE),
    queryFn: ({ signal }) =>
      modelApi.routes({ scope: SHARED_INSTANCE_SCOPE }, { signal }),
    enabled: canView && !orgContext.isLoading,
  });

  const records = filterAssistantInstances(
    (instancesQuery.data?.records || []) as any[],
  );
  const total = instancesQuery.data?.total || 0;
  const routes = routesQuery.data || [];
  const routeOptions = useMemo(
    () =>
      (routes as any[]).map((route) => ({
        value: route.id,
        label: route.providerName
          ? `${route.providerName} / ${route.modelName}`
          : route.modelName,
      })),
    [routes],
  );
  const ownerName = useMemo(
    () => resolveSharedEnterpriseName(orgContext),
    [orgContext],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.sharedPagePrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.all(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.chatSessions(tenantId),
    });
  };

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (record: any) => {
    setEditing(record);
    setEditorOpen(true);
  };

  const submitEditor = async (values: Record<string, any>) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload = buildSharedInstancePayload(values);
      if (editing) {
        await instanceApi.update(editing.id, payload);
        if ((values.modelRouteId ?? null) !== (editing.modelRouteId ?? null)) {
          await instanceApi.setModelRoute(
            editing.id,
            values.modelRouteId ?? null,
          );
        }
      } else {
        await instanceApi.create(
          { ...payload, modelRouteId: values.modelRouteId ?? undefined },
          SHARED_INSTANCE_SCOPE,
        );
      }
      message.success(
        intl.formatMessage({
          id: editing ? 'settings.updated' : 'settings.created',
        }),
      );
      setEditorOpen(false);
      setEditing(null);
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const removeInstance = (record: any) => {
    const builtin = isBuiltinSharedInstanceRole(record.instanceRole);
    modal.confirm({
      title: intl.formatMessage({
        id: builtin
          ? 'tenantAdmin.shared.instances.builtinDeleteTitle'
          : 'tenantAdmin.shared.instances.deleteTitle',
      }),
      content: intl.formatMessage(
        {
          id: builtin
            ? 'tenantAdmin.shared.instances.builtinDeleteConfirm'
            : 'tenantAdmin.shared.instances.deleteConfirm',
        },
        { name: record.name || `#${record.id}` },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await instanceApi.delete(record.id);
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          if (records.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
            setPage(page - 1);
          }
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

  if (!canView) {
    return (
      <div className="empty-block">
        {intl.formatMessage({ id: 'tenantAdmin.shared.noPermission' })}
      </div>
    );
  }

  const columns: TableProps<any>['columns'] = [
    {
      title: intl.formatMessage({ id: 'common.name' }),
      dataIndex: 'name',
      width: SHARED_INSTANCE_TABLE_COLUMN_WIDTHS.name,
      render: (value: string, record: any) => {
        const builtin = isBuiltinSharedInstanceRole(record.instanceRole);
        return (
          <div>
            <div className="inline-actions">
              <strong>{value || `#${record.id}`}</strong>
              <TagPill
                tone={
                  String(record.instanceRole || '').toUpperCase() ===
                  INSTANCE_ROLE.CHAT
                    ? 'blue'
                    : 'purple'
                }
              >
                {intl.formatMessage({
                  id: sharedInstanceRoleLabelKey(record.instanceRole),
                })}
              </TagPill>
              {builtin ? (
                <TagPill tone="blue">
                  {intl.formatMessage({
                    id: 'tenantAdmin.shared.instances.builtin',
                  })}
                </TagPill>
              ) : null}
              {isTaskBoundInstance(record) ? (
                <TagPill tone="teal">
                  {intl.formatMessage({ id: 'instances.taskBoundTag' })}
                </TagPill>
              ) : null}
            </div>
            <div className="faint cell-sub">
              {record.description || record.businessType || '-'}
            </div>
            {isTaskBoundInstance(record) ? (
              <div className="faint cell-sub">
                {intl.formatMessage(
                  { id: 'instances.taskBoundBusiness' },
                  { businessType: record.businessType },
                )}
              </div>
            ) : null}
            {builtin ? (
              <div className="faint cell-sub">
                {intl.formatMessage({
                  id: 'tenantAdmin.shared.instances.builtinHint',
                })}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'resources.scope.label' }),
      width: SHARED_INSTANCE_TABLE_COLUMN_WIDTHS.scope,
      render: (_: unknown, record: any) => {
        const scope = record.ownerScope || SHARED_INSTANCE_SCOPE;
        return (
          <div>
            <ResourceScopeBadge
              scope={scope}
              readOnlyInherited={isInheritedEnterpriseScope(scope, orgContext)}
            />
            {ownerName ? (
              <div className="faint cell-sub">{ownerName}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'instances.modelRoute' }),
      width: SHARED_INSTANCE_TABLE_COLUMN_WIDTHS.modelRoute,
      render: (_: unknown, record: any) => {
        const route = resolveRouteById(routes, record.modelRouteId);
        if (!route) return <span className="faint">-</span>;
        return (
          <div>
            <div>{route.modelName}</div>
            <div className="faint cell-sub">
              {route.providerName || `#${route.providerId}`}
            </div>
          </div>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'common.status' }),
      dataIndex: 'status',
      width: SHARED_INSTANCE_TABLE_COLUMN_WIDTHS.status,
      render: (value?: string | null) => (
        <TagPill tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}>
          {intl.formatMessage({
            id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
          })}
        </TagPill>
      ),
    },
    ...(canView
      ? [
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: SHARED_INSTANCE_TABLE_COLUMN_WIDTHS.actions,
            fixed: 'right' as const,
            render: (_: unknown, record: any) => (
              <div className="table-actions">
                <Button
                  size="small"
                  onClick={() =>
                    setDetailTarget({
                      record,
                      tab: 'overview',
                      readonly: readOnly,
                    })
                  }
                >
                  {intl.formatMessage({ id: 'instances.viewDetails' })}
                </Button>
                {!readOnly &&
                (perms.canBindCapabilities || perms.canUnbindCapabilities) ? (
                  <Button size="small" onClick={() => setBindingTarget(record)}>
                    {intl.formatMessage({ id: 'instances.capabilities' })}
                  </Button>
                ) : null}
                {!readOnly && perms.canUpdate ? (
                  <Button size="small" onClick={() => openEdit(record)}>
                    {intl.formatMessage({ id: 'common.edit' })}
                  </Button>
                ) : null}
                {!readOnly &&
                perms.canDelete &&
                !isBuiltinSharedInstanceRole(record.instanceRole) ? (
                  <Button
                    size="small"
                    danger
                    onClick={() => removeInstance(record)}
                  >
                    {intl.formatMessage({ id: 'common.delete' })}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="section-title">
        <span>
          {intl.formatMessage({ id: 'tenantAdmin.shared.tab.instances' })}
        </span>
        {perms.canCreate ? (
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreate}
          >
            {intl.formatMessage({ id: 'tenantAdmin.shared.instances.create' })}
          </Button>
        ) : null}
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: readOnly
            ? 'tenantAdmin.shared.instances.inheritedDescription'
            : 'tenantAdmin.shared.instances.description',
        })}
      </p>
      <div className="tenant-admin-filters">
        <Input.Search
          size="small"
          allowClear
          style={{ width: 220 }}
          placeholder={intl.formatMessage({
            id: 'tenantAdmin.shared.instances.searchPlaceholder',
          })}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>
      <QueryFeedback
        loading={instancesQuery.isLoading}
        error={instancesQuery.error}
        onRetry={() => void instancesQuery.refetch()}
      >
        <div className="color-card">
          <DataTable
            rowKey="id"
            dataSource={records}
            columns={columns}
            scroll={{ x: SHARED_INSTANCE_TABLE_SCROLL_X }}
            locale={{
              emptyText: intl.formatMessage({
                id: 'tenantAdmin.shared.instances.empty',
              }),
            }}
          />
          <BackendPagination
            page={page}
            pageSize={PAGINATION.COMPACT_PAGE_SIZE}
            total={total}
            onChange={(next) => setPage(next)}
          />
        </div>
      </QueryFeedback>

      <SharedInstanceEditorModal
        open={editorOpen}
        editing={editing}
        routeOptions={routeOptions}
        submitting={submitting}
        onCancel={() => {
          setEditorOpen(false);
          setEditing(null);
        }}
        onSubmit={submitEditor}
      />

      {bindingTarget ? (
        <InstanceBindingModal
          target={bindingTarget}
          canBind={!readOnly && perms.canBindCapabilities}
          canUnbind={!readOnly && perms.canUnbindCapabilities}
          onClose={() => setBindingTarget(null)}
          onChanged={invalidate}
        />
      ) : null}

      <InstanceDetailDrawer
        open={Boolean(detailTarget)}
        instanceId={detailTarget?.record?.id}
        initialTab={detailTarget?.tab || 'overview'}
        readonly={detailTarget?.readonly || readOnly || !perms.canUpdate}
        onClose={() => setDetailTarget(null)}
        onEdit={
          !readOnly && perms.canUpdate
            ? (record) => {
                setDetailTarget(null);
                openEdit(record);
              }
            : undefined
        }
      />
    </>
  );
}
