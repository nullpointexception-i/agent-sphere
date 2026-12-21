import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Select } from 'antd';
import { useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_LABEL_KEYS,
  RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { ApplicationFormModal } from '@/features/applications/ApplicationFormModal';
import { ApplicationRowActions } from '@/features/applications/components/ApplicationRowActions';
import { ManageMembersModal } from '@/features/applications/ManageMembersModal';
import { ManageScenesModal } from '@/features/applications/ManageScenesModal';
import {
  APPLICATION_STATUS_OPTIONS,
  applicationTypeLabelKey,
  canManageSharedApplicationScope,
  defaultSharedAppScope,
  entryModeLabelKey,
  isReadOnlyInheritedApplication,
  MANAGEMENT_APP_TYPE_OPTIONS,
  nextToggleStatus,
  normalizeApplicationOwnerScope,
  sharedFilterScopes,
  statusValueLabelKey,
} from '@/features/applications/model';
import { applicationQueryKeys } from '@/features/applications/queryKeys';
import type { ApplicationVO } from '@/features/applications/types';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { QueryFeedback } from '../components/QueryFeedback';

export function AppsSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [appType, setAppType] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [scopeOverride, setScopeOverride] = useState<string>();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationVO | null>(null);
  const [sceneTarget, setSceneTarget] = useState<ApplicationVO | null>(null);
  const [memberTarget, setMemberTarget] = useState<ApplicationVO | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<number | null>(null);

  const canReadApps = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);
  const canCreate = hasPermission(permissions, PERMISSIONS.APPLICATION_CREATE);
  const canManageTenant = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_TENANT_MANAGE,
  );
  const canReadScenes = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_SCENE_READ,
  );
  const scopes = sharedFilterScopes(orgContext);
  const defaultScope = defaultSharedAppScope(orgContext);
  const activeScope =
    scopeOverride && scopes.includes(scopeOverride)
      ? scopeOverride
      : defaultScope;
  const canCreateShared = Boolean(
    activeScope &&
      canCreate &&
      canManageSharedApplicationScope(activeScope, {
        canManageTenant,
        orgContext,
      }),
  );
  const canQuery = Boolean(activeScope) && canReadApps && !orgContext.isLoading;

  const appsQuery = useQuery({
    queryKey: applicationQueryKeys.manage(
      tenantId,
      page,
      keyword,
      appType,
      status,
      activeScope,
      false,
    ),
    queryFn: () =>
      applicationApi.manageApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
        appType: appType || undefined,
        status: status || undefined,
        ownerScope: activeScope,
        includeSystem: false,
      }),
    enabled: canQuery,
  });

  const rows = (appsQuery.data?.records ?? []) as ApplicationVO[];
  const total = appsQuery.data?.total ?? 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.managePrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: applicationQueryKeys.discoverPrefix(tenantId),
    });
  };

  const search = (value: string) => {
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  };

  const toggleStatus = async (app: ApplicationVO) => {
    setBusyStatusId(app.id);
    try {
      await applicationApi.manageSetStatus(
        app.id,
        nextToggleStatus(app.status),
      );
      message.success(intl.formatMessage({ id: 'apps.saved' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'apps.actionFailed' })),
      );
    } finally {
      setBusyStatusId(null);
    }
  };

  const removeApp = (app: ApplicationVO) => {
    const appName = app.name || app.nameKey || app.appKey;
    modal.confirm({
      title: intl.formatMessage({ id: 'apps.deleteTitle' }),
      content: intl.formatMessage({ id: 'apps.deleteDesc' }, { name: appName }),
      okText: intl.formatMessage({ id: 'apps.confirm' }),
      cancelText: intl.formatMessage({ id: 'apps.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await applicationApi.manageDelete(app.id);
          message.success(intl.formatMessage({ id: 'apps.deleted' }));
          if (rows.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
            setPage(page - 1);
          }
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

  const scopeOptions = scopes.map((item) => ({
    value: item,
    label: intl.formatMessage({
      id: RESOURCE_SCOPE_LABEL_KEYS[item] ?? RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
    }),
  }));

  const allowedOwnerScopes = editing
    ? [
        normalizeApplicationOwnerScope(editing.ownerScope) ??
          RESOURCE_SCOPE.USER,
      ]
    : activeScope
      ? [activeScope]
      : [RESOURCE_SCOPE.USER];

  const columns = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnApp' }),
      dataIndex: 'name',
      render: (value: string | undefined, record: ApplicationVO) => (
        <div>
          <div className="inline-actions">
            <strong>{value || record.nameKey || record.appKey}</strong>
            <TagPill
              tone={
                record.appType === APPLICATION_TYPE.SYSTEM ? 'purple' : 'blue'
              }
            >
              {intl.formatMessage({
                id: applicationTypeLabelKey(record.appType),
              })}
            </TagPill>
          </div>
          <div className="faint cell-sub">{record.appKey || '-'}</div>
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnEntryMode' }),
      dataIndex: 'entryMode',
      width: 180,
      render: (value: string | undefined, record: ApplicationVO) => (
        <div>
          <div>{intl.formatMessage({ id: entryModeLabelKey(value) })}</div>
          {record.entryUrl ? (
            <div className="faint cell-sub">{record.entryUrl}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'resources.scope.label' }),
      dataIndex: 'ownerScope',
      width: 160,
      render: (value: string | undefined, record: ApplicationVO) => (
        <ResourceScopeBadge
          scope={value}
          readOnlyInherited={isReadOnlyInheritedApplication(record, orgContext)}
        />
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnStatus' }),
      dataIndex: 'status',
      width: 110,
      render: (value: string | undefined) => (
        <TagPill
          tone={value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'}
        >
          {intl.formatMessage({ id: statusValueLabelKey(value) })}
        </TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnOwner' }),
      dataIndex: 'ownerName',
      width: 130,
      render: (value: string | undefined) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnCounts' }),
      width: 220,
      render: (_: unknown, record: ApplicationVO) => (
        <span className="faint">
          {intl.formatMessage(
            { id: 'tenantAdmin.apps.countsValue' },
            {
              scenes: record.sceneCount ?? 0,
              members: record.memberCount ?? 0,
            },
          )}
        </span>
      ),
    },
    {
      title: intl.formatMessage({ id: 'common.actions' }),
      width: 320,
      render: (_: unknown, record: ApplicationVO) => (
        <ApplicationRowActions
          app={record}
          canReadScenes={canReadScenes}
          canReadMembers={canReadApps}
          onOpenScenes={setSceneTarget}
          onOpenMembers={setMemberTarget}
          onEdit={(target) => {
            setEditing(target);
            setEditorOpen(true);
          }}
          onToggleStatus={(target) => {
            void toggleStatus(target);
          }}
          onDelete={removeApp}
          busyStatusId={busyStatusId}
          allowPlatformScope={false}
        />
      ),
    },
  ];

  const renderBody = () => {
    if (orgContext.isLoading) {
      return (
        <QueryFeedback loading>
          <div />
        </QueryFeedback>
      );
    }
    if (!scopes.length || !activeScope) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'apps.sharedScopeUnavailable' })}
        </div>
      );
    }
    return (
      <QueryFeedback
        loading={appsQuery.isLoading}
        error={appsQuery.error}
        onRetry={() => void appsQuery.refetch()}
      >
        <div className="color-card">
          <DataTable
            rowKey="id"
            dataSource={rows}
            columns={columns}
            locale={{
              emptyText: intl.formatMessage({ id: 'apps.sharedEmpty' }),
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
    );
  };

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.sharedManageTitle' })}</span>
        {canCreateShared ? (
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
          >
            {intl.formatMessage({ id: 'apps.createApp' })}
          </Button>
        ) : null}
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'apps.sharedManageDesc' })}
      </p>

      {scopes.length && activeScope ? (
        <div className="tenant-admin-filters">
          <Input.Search
            size="small"
            allowClear
            style={{ width: 220 }}
            placeholder={intl.formatMessage({ id: 'apps.searchPlaceholder' })}
            onSearch={search}
          />
          <Select
            size="small"
            style={{ width: 170 }}
            value={activeScope}
            options={scopeOptions}
            onChange={(value?: string) => {
              setScopeOverride(value);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <Select
            allowClear
            size="small"
            style={{ width: 150 }}
            value={appType}
            placeholder={intl.formatMessage({ id: 'apps.filterType' })}
            options={MANAGEMENT_APP_TYPE_OPTIONS.filter(
              (item) => item !== APPLICATION_TYPE.SYSTEM,
            ).map((item) => ({
              value: item,
              label: intl.formatMessage({ id: applicationTypeLabelKey(item) }),
            }))}
            onChange={(value?: string) => {
              setAppType(value);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <Select
            allowClear
            size="small"
            style={{ width: 130 }}
            value={status}
            placeholder={intl.formatMessage({ id: 'apps.filterStatus' })}
            options={APPLICATION_STATUS_OPTIONS.map((item) => ({
              value: item,
              label: intl.formatMessage({ id: statusValueLabelKey(item) }),
            }))}
            onChange={(value?: string) => {
              setStatus(value);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
        </div>
      ) : null}

      {renderBody()}

      <ApplicationFormModal
        open={editorOpen}
        app={editing}
        allowedOwnerScopes={allowedOwnerScopes}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          const created = !editing;
          setEditorOpen(false);
          setEditing(null);
          if (created) setPage(PAGINATION.DEFAULT_PAGE);
          invalidate();
        }}
      />

      {sceneTarget ? (
        <ManageScenesModal
          app={sceneTarget}
          onClose={() => setSceneTarget(null)}
        />
      ) : null}

      {memberTarget ? (
        <ManageMembersModal
          app={memberTarget}
          onClose={() => setMemberTarget(null)}
        />
      ) : null}
    </>
  );
}
