import { PlusOutlined, SettingOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl, useLocation } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/contexts/AuthContext';
import { fetchPersonalModelRoutes } from '@/features/instances/chatQueries';
import { InstanceBindingModal } from '@/features/instances/components/InstanceBindingModal';
import {
  InstanceDetailDrawer,
  type InstanceDetailTab,
} from '@/features/instances/components/InstanceDetailDrawer';
import { InstanceEditorModal } from '@/features/instances/components/InstanceEditorModal';
import { PersonalInstancesTable } from '@/features/instances/components/PersonalInstancesTable';
import { SharedInstancesPanel } from '@/features/instances/components/SharedInstancesPanel';
import {
  INSTANCE_VIEW,
  type InstanceView,
  PERSONAL_INSTANCE_ROLE,
  PERSONAL_INSTANCE_SCOPE,
  SHARED_INSTANCE_SCOPE,
} from '@/features/instances/constants';
import {
  buildPersonalInstancePayload,
  canManageSharedResources,
  canViewSharedInstances,
  filterAssistantInstances,
  resolveSharedEnterpriseName,
  sharedInstancesAdminPath,
} from '@/features/instances/model';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import './instances.css';

export function InstancePage() {
  const intl = useIntl();
  const location = useLocation();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [view, setView] = useState<InstanceView>(INSTANCE_VIEW.PERSONAL);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [sharedPage, setSharedPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [sharedKeyword, setSharedKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [bindingTarget, setBindingTarget] = useState<any>(null);
  const [detailTarget, setDetailTarget] = useState<{
    record: any;
    tab: InstanceDetailTab;
    readonly: boolean;
  } | null>(null);

  const canCreate = hasPermission(permissions, PERMISSIONS.INSTANCE_CREATE);
  const canUpdate = hasPermission(permissions, PERMISSIONS.INSTANCE_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.INSTANCE_DELETE);
  const canBind = hasPermission(
    permissions,
    PERMISSIONS.INSTANCE_CAPABILITY_BIND,
  );
  const canUnbind = hasPermission(
    permissions,
    PERMISSIONS.INSTANCE_CAPABILITY_UNBIND,
  );
  const canManageShared = canManageSharedResources(permissions, orgContext);
  const canViewShared = canViewSharedInstances(permissions, orgContext);

  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.page(
      tenantId,
      page,
      PERSONAL_INSTANCE_SCOPE,
      keyword,
    ),
    queryFn: ({ signal }) =>
      instanceApi.page(
        {
          page,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          scope: PERSONAL_INSTANCE_SCOPE,
          instanceRole: PERSONAL_INSTANCE_ROLE,
          keyword: keyword || undefined,
        },
        { signal },
      ),
  });
  const routesQuery = useQuery({
    queryKey: instanceQueryKeys.modelRoutes(tenantId, PERSONAL_INSTANCE_SCOPE),
    queryFn: ({ signal }) => fetchPersonalModelRoutes({ signal }),
  });
  const sharedInstancesQuery = useQuery({
    queryKey: instanceQueryKeys.sharedPage(
      tenantId,
      SHARED_INSTANCE_SCOPE,
      sharedPage,
      sharedKeyword,
    ),
    queryFn: ({ signal }) =>
      instanceApi.page(
        {
          page: sharedPage,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          scope: SHARED_INSTANCE_SCOPE,
          keyword: sharedKeyword || undefined,
        },
        { signal },
      ),
    enabled: canViewShared && view === INSTANCE_VIEW.SHARED,
  });
  const sharedRoutesQuery = useQuery({
    queryKey: instanceQueryKeys.modelRoutes(tenantId, SHARED_INSTANCE_SCOPE),
    queryFn: ({ signal }) =>
      modelApi.routes({ scope: SHARED_INSTANCE_SCOPE }, { signal }),
    enabled: canViewShared && view === INSTANCE_VIEW.SHARED,
  });

  const records = filterAssistantInstances(instancesQuery.data?.records || []);
  const total = instancesQuery.data?.total || 0;
  const sharedRecords = filterAssistantInstances(
    sharedInstancesQuery.data?.records || [],
  );
  const sharedTotal = sharedInstancesQuery.data?.total || 0;
  const routeOptions = useMemo(
    () =>
      (routesQuery.data || []).map((route: any) => ({
        value: route.id,
        label: route.providerName
          ? `${route.providerName} / ${route.modelName}`
          : route.modelName,
      })),
    [routesQuery.data],
  );
  const sharedOwnerName = useMemo(
    () => resolveSharedEnterpriseName(orgContext),
    [orgContext],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.pagePrefix(tenantId),
    });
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

  const openEditor = (record?: any) => {
    setEditing(record || null);
    setEditorOpen(true);
  };

  const openBindingModal = (record: any) => {
    setBindingTarget(record);
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === '1' && canCreate) {
      setEditing(null);
      setEditorOpen(true);
      history.replace(ROUTES.INSTANCES);
    }
  }, [canCreate, location.search]);

  useEffect(() => {
    if (view === INSTANCE_VIEW.SHARED && !canViewShared) {
      setView(INSTANCE_VIEW.PERSONAL);
    }
  }, [canViewShared, view]);

  const submitEditor = async (values: Record<string, any>) => {
    try {
      const payload = buildPersonalInstancePayload(values);
      if (editing) {
        await instanceApi.update(editing.id, payload);
        if ((values.modelRouteId || null) !== (editing.modelRouteId || null)) {
          await instanceApi.setModelRoute(
            editing.id,
            values.modelRouteId || null,
          );
        }
      } else {
        await instanceApi.create(
          { ...payload, modelRouteId: values.modelRouteId || undefined },
          PERSONAL_INSTANCE_SCOPE,
        );
      }
      message.success(
        intl.formatMessage({
          id: editing ? 'settings.updated' : 'settings.created',
        }),
      );
      setEditorOpen(false);
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    }
  };

  const removeInstance = (record: any) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'instances.deleteTitle' }),
      content: intl.formatMessage(
        { id: 'instances.deleteDesc' },
        { name: record.name },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await instanceApi.delete(record.id);
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          invalidate();
          if (records.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
            setPage(page - 1);
          }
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

  return (
    <div className="page-surface">
      <PageHeader
        title={intl.formatMessage({ id: 'instances.title' })}
        description={intl.formatMessage({ id: 'instances.description' })}
        back={{
          label: intl.formatMessage({ id: 'common.back' }),
          onClick: () => history.push(ROUTES.CHAT),
        }}
        extra={
          <div className="inline-actions">
            {view === INSTANCE_VIEW.PERSONAL ? (
              <Input.Search
                size="small"
                allowClear
                style={{ width: 200 }}
                placeholder={intl.formatMessage({ id: 'common.search' })}
                onSearch={(value) => {
                  setKeyword(value.trim());
                  setPage(PAGINATION.DEFAULT_PAGE);
                }}
              />
            ) : null}
            {canManageShared ? (
              <Button
                size="small"
                icon={<SettingOutlined />}
                onClick={() => history.push(sharedInstancesAdminPath())}
              >
                {intl.formatMessage({ id: 'instances.manageSharedResources' })}
              </Button>
            ) : null}
            {canCreate ? (
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => openEditor()}
              >
                {intl.formatMessage({ id: 'instances.create' })}
              </Button>
            ) : null}
          </div>
        }
      />
      {canViewShared ? (
        <div className="inline-actions" style={{ marginBottom: 14 }}>
          <div className="pill-tabs">
            <button
              type="button"
              className={view === INSTANCE_VIEW.PERSONAL ? 'active' : ''}
              onClick={() => setView(INSTANCE_VIEW.PERSONAL)}
            >
              {intl.formatMessage({ id: 'instances.view.personal' })}
            </button>
            <button
              type="button"
              className={view === INSTANCE_VIEW.SHARED ? 'active' : ''}
              onClick={() => setView(INSTANCE_VIEW.SHARED)}
            >
              {intl.formatMessage({ id: 'instances.view.shared' })}
            </button>
          </div>
        </div>
      ) : null}
      {view === INSTANCE_VIEW.SHARED ? (
        <SharedInstancesPanel
          loading={sharedInstancesQuery.isLoading}
          error={sharedInstancesQuery.isError}
          records={sharedRecords}
          routes={sharedRoutesQuery.data || []}
          page={sharedPage}
          total={sharedTotal}
          keyword={sharedKeyword}
          ownerName={sharedOwnerName}
          readOnlyInherited={orgContext.isOrganization}
          onPageChange={(next) => setSharedPage(next)}
          onSearch={(next) => {
            setSharedKeyword(next);
            setSharedPage(PAGINATION.DEFAULT_PAGE);
          }}
          onView={(record) =>
            setDetailTarget({
              record,
              tab: 'overview',
              readonly: true,
            })
          }
        />
      ) : (
        <PersonalInstancesTable
          loading={instancesQuery.isLoading}
          records={records}
          routes={routesQuery.data || []}
          page={page}
          total={total}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onPageChange={(next) => setPage(next)}
          onView={(record, tab) =>
            setDetailTarget({
              record,
              tab: tab || 'overview',
              readonly: false,
            })
          }
          onOpenBinding={openBindingModal}
          onEdit={openEditor}
          onDelete={removeInstance}
        />
      )}

      <InstanceEditorModal
        open={editorOpen}
        editing={editing}
        routeOptions={routeOptions}
        onCancel={() => setEditorOpen(false)}
        onSubmit={submitEditor}
      />

      {bindingTarget ? (
        <InstanceBindingModal
          target={bindingTarget}
          canBind={canBind}
          canUnbind={canUnbind}
          onClose={() => setBindingTarget(null)}
          onChanged={invalidate}
        />
      ) : null}

      <InstanceDetailDrawer
        open={Boolean(detailTarget)}
        instanceId={detailTarget?.record?.id}
        initialTab={detailTarget?.tab || 'overview'}
        readonly={detailTarget?.readonly || !canUpdate}
        onClose={() => setDetailTarget(null)}
        onEdit={
          canUpdate
            ? (record) => {
                setDetailTarget(null);
                openEditor(record);
              }
            : undefined
        }
      />
    </div>
  );
}
