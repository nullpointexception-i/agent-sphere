import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Select, Switch } from 'antd';
import { useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { APPLICATION_TYPE, APPLICATION_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { ApplicationFormModal } from '@/features/applications/ApplicationFormModal';
import { ApplicationRowActions } from '@/features/applications/components/ApplicationRowActions';
import {
  APPLICATION_STATUS_OPTIONS,
  applicationTypeLabelKey,
  entryModeLabelKey,
  MANAGEMENT_APP_TYPE_OPTIONS,
  nextToggleStatus,
  normalizeApplicationOwnerScope,
  statusValueLabelKey,
} from '@/features/applications/model';
import { applicationQueryKeys } from '@/features/applications/queryKeys';
import type { ApplicationVO } from '@/features/applications/types';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { PLATFORM_APP_OWNER_SCOPE } from '../constants';
import {
  canCreateSystemApp,
  canManageSystemApps,
  canReadSystemApps,
  SYSTEM_APP_PAGE_SIZE,
} from '../model';
import { SystemAppMembersModal } from '../components/SystemAppMembersModal';
import { SystemAppScenesModal } from '../components/SystemAppScenesModal';

const SEARCH_WIDTH = 220;
const FILTER_WIDTH = 160;

export function SystemAppsSection() {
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
  const [includeSystem, setIncludeSystem] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationVO | null>(null);
  const [sceneTarget, setSceneTarget] = useState<ApplicationVO | null>(null);
  const [memberTarget, setMemberTarget] = useState<ApplicationVO | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<number | null>(null);

  const canRead = canReadSystemApps(permissions, orgContext);
  const canManage = canManageSystemApps(permissions, orgContext);
  const canCreate = canCreateSystemApp(permissions, orgContext);
  const canReadScenes = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_SCENE_READ,
  );
  const canReadMembers = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);

  const appsQuery = useQuery({
    queryKey: applicationQueryKeys.manage(
      tenantId,
      page,
      keyword,
      appType,
      status,
      PLATFORM_APP_OWNER_SCOPE,
      includeSystem,
    ),
    queryFn: () =>
      applicationApi.manageApps({
        page,
        pageSize: SYSTEM_APP_PAGE_SIZE,
        keyword: keyword || undefined,
        appType: appType || undefined,
        status: status || undefined,
        ownerScope: PLATFORM_APP_OWNER_SCOPE,
        includeSystem,
      }),
    enabled: canRead && !orgContext.isLoading,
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

  const renderBody = () => {
    if (orgContext.isLoading) {
      return (
        <QueryFeedback loading>
          <div />
        </QueryFeedback>
      );
    }
    if (!orgContext.isPlatform) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'platformAdmin.systemApps.platformOnly' })}
        </div>
      );
    }
    if (!canRead) {
      return (
        <div className="empty-block">
          {intl.formatMessage({ id: 'platformAdmin.systemApps.noPermission' })}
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
          <DataTable<ApplicationVO>
            rowKey="id"
            dataSource={rows}
            locale={{
              emptyText: intl.formatMessage({
                id: 'platformAdmin.systemApps.empty',
              }),
            }}
            columns={[
              {
                title: intl.formatMessage({ id: 'apps.name' }),
                dataIndex: 'name',
                render: (value: string | undefined, record) => (
                  <div>
                    <div className="inline-actions">
                      <strong>{value || record.nameKey || record.appKey}</strong>
                      <TagPill
                        tone={
                          record.appType === APPLICATION_TYPE.SYSTEM
                            ? 'purple'
                            : 'blue'
                        }
                      >
                        {intl.formatMessage({
                          id: applicationTypeLabelKey(record.appType),
                        })}
                      </TagPill>
                    </div>
                    <div className="faint cell-sub">{record.appKey}</div>
                  </div>
                ),
              },
              {
                title: intl.formatMessage({ id: 'apps.entryMode' }),
                dataIndex: 'entryMode',
                width: 200,
                render: (value: string | undefined, record) => (
                  <div>
                    <div>
                      {intl.formatMessage({ id: entryModeLabelKey(value) })}
                    </div>
                    {record.entryUrl ? (
                      <div className="faint cell-sub">{record.entryUrl}</div>
                    ) : null}
                  </div>
                ),
              },
              {
                title: intl.formatMessage({ id: 'resources.scope.label' }),
                dataIndex: 'ownerScope',
                width: 130,
                render: (value: string | undefined) => (
                  <ResourceScopeBadge scope={value} />
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.status' }),
                dataIndex: 'status',
                width: 100,
                render: (value: string | undefined) => (
                  <TagPill
                    tone={value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'}
                  >
                    {intl.formatMessage({ id: statusValueLabelKey(value) })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({ id: 'apps.counts' }),
                width: 170,
                render: (_: unknown, record) => (
                  <span className="faint">
                    {intl.formatMessage(
                      { id: 'apps.sceneCount' },
                      { count: record.sceneCount ?? 0 },
                    )}
                    {' / '}
                    {intl.formatMessage(
                      { id: 'apps.memberCount' },
                      { count: record.memberCount ?? 0 },
                    )}
                  </span>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 340,
                render: (_: unknown, record) => (
                  <ApplicationRowActions
                    app={record}
                    canReadScenes={canReadScenes}
                    canReadMembers={canReadMembers}
                    onOpenScenes={setSceneTarget}
                    onOpenMembers={setMemberTarget}
                    onEdit={(target) => {
                      setEditing(target);
                      setEditorOpen(true);
                    }}
                    onToggleStatus={(target) => void toggleStatus(target)}
                    onDelete={removeApp}
                    busyStatusId={busyStatusId}
                    allowPlatformScope
                  />
                ),
              },
            ]}
          />
          <BackendPagination
            page={page}
            pageSize={SYSTEM_APP_PAGE_SIZE}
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
        <span>{intl.formatMessage({ id: 'platformAdmin.systemApps' })}</span>
        <div className="platform-admin-filters">
          <Input.Search
            size="small"
            allowClear
            style={{ width: SEARCH_WIDTH }}
            placeholder={intl.formatMessage({ id: 'apps.searchPlaceholder' })}
            onSearch={(value) => {
              setKeyword(value.trim());
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={appsQuery.isFetching}
            onClick={() => void appsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'common.refresh' })}
          </Button>
          {canCreate ? (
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
      </div>

      <div className="platform-admin-filters">
        <Select
          allowClear
          size="small"
          style={{ width: FILTER_WIDTH }}
          value={appType}
          placeholder={intl.formatMessage({ id: 'apps.filterType' })}
          options={MANAGEMENT_APP_TYPE_OPTIONS.map((item) => ({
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
          style={{ width: FILTER_WIDTH }}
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
        <span className="inline-actions faint">
          <Switch
            size="small"
            checked={includeSystem}
            onChange={(checked) => {
              setIncludeSystem(checked);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <span>{intl.formatMessage({ id: 'apps.includeSystem' })}</span>
        </span>
      </div>

      {renderBody()}

      <ApplicationFormModal
        open={editorOpen}
        app={editing}
        allowedOwnerScopes={[
          editing
            ? (normalizeApplicationOwnerScope(editing.ownerScope) ??
              PLATFORM_APP_OWNER_SCOPE)
            : PLATFORM_APP_OWNER_SCOPE,
        ]}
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
        <SystemAppScenesModal
          app={sceneTarget}
          canManage={canManage}
          onClose={() => setSceneTarget(null)}
        />
      ) : null}

      {memberTarget ? (
        <SystemAppMembersModal
          app={memberTarget}
          canManage={canManage}
          onClose={() => setMemberTarget(null)}
        />
      ) : null}
    </>
  );
}
