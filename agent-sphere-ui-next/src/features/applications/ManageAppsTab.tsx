import { PlusOutlined } from '@ant-design/icons';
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
import {
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_LABEL_KEYS,
  RESOURCE_SCOPE_OPTIONS,
  RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationFormModal } from './ApplicationFormModal';
import { ApplicationRowActions } from './components/ApplicationRowActions';
import { ApplicationsErrorState } from './ErrorState';
import { ManageMembersModal } from './ManageMembersModal';
import { ManageScenesModal } from './ManageScenesModal';
import {
  APPLICATION_STATUS_OPTIONS,
  applicationTypeLabelKey,
  MANAGEMENT_APP_TYPE_OPTIONS,
  nextToggleStatus,
  normalizeApplicationOwnerScope,
  statusValueLabelKey,
} from './model';
import { applicationQueryKeys } from './queryKeys';
import type { ApplicationVO } from './types';

export function ManageAppsTab() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [appType, setAppType] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [ownerScope, setOwnerScope] = useState<string>();
  const [includeSystem, setIncludeSystem] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationVO | null>(null);
  const [sceneTarget, setSceneTarget] = useState<ApplicationVO | null>(null);
  const [memberTarget, setMemberTarget] = useState<ApplicationVO | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<number | null>(null);

  const canCreate = hasPermission(permissions, PERMISSIONS.APPLICATION_CREATE);
  const canReadScenes = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_SCENE_READ,
  );
  const canReadMembers = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_READ,
  );

  const appsQuery = useQuery({
    queryKey: applicationQueryKeys.manage(
      tenantId,
      page,
      keyword,
      appType,
      status,
      ownerScope,
      includeSystem,
    ),
    queryFn: () =>
      applicationApi.manageApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
        appType: appType || undefined,
        status: status || undefined,
        ownerScope: ownerScope || undefined,
        includeSystem,
      }),
  });

  const records = (appsQuery.data?.records ?? []) as ApplicationVO[];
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
    setSearchText(value);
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
          if (records.length === 1 && page > PAGINATION.DEFAULT_PAGE) {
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

  const renderTable = () => {
    if (appsQuery.isError && !records.length) {
      return (
        <ApplicationsErrorState
          message={toErrorMessage(
            appsQuery.error,
            intl.formatMessage({ id: 'apps.loadFailed' }),
          )}
          onRetry={() => void appsQuery.refetch()}
        />
      );
    }
    return (
      <>
        <DataTable
          rowKey="id"
          loading={appsQuery.isLoading}
          dataSource={records}
          locale={{ emptyText: intl.formatMessage({ id: 'apps.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'apps.name' }),
              dataIndex: 'name',
              render: (value: string | undefined, record: ApplicationVO) => (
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
              title: intl.formatMessage({ id: 'resources.scope.label' }),
              dataIndex: 'ownerScope',
              width: 140,
              render: (value: string | undefined) => (
                <ResourceScopeBadge scope={value} />
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.owner' }),
              dataIndex: 'ownerName',
              width: 140,
              render: (value: string | undefined, record: ApplicationVO) =>
                value || (record.ownerUserId ? `#${record.ownerUserId}` : '-'),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 110,
              render: (value: string | undefined) => (
                <TagPill
                  tone={
                    value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'
                  }
                >
                  {intl.formatMessage({ id: statusValueLabelKey(value) })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'apps.counts' }),
              width: 170,
              render: (_: unknown, record: ApplicationVO) => (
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
              render: (_: unknown, record: ApplicationVO) => (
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
                  onToggleStatus={(target) => {
                    void toggleStatus(target);
                  }}
                  onDelete={removeApp}
                  busyStatusId={busyStatusId}
                  allowPlatformScope={false}
                />
              ),
            },
          ]}
        />
        <BackendPagination
          page={page}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={total}
          onChange={(next) => setPage(next)}
        />
      </>
    );
  };

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'apps.manageTitle' })}</span>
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

      <div className="apps-manage-toolbar">
        <Input.Search
          allowClear
          className="apps-manage-search"
          value={searchText}
          placeholder={intl.formatMessage({ id: 'apps.searchPlaceholder' })}
          onChange={(event) => {
            const value = event.target.value;
            setSearchText(value);
            if (!value) search('');
          }}
          onSearch={search}
        />
        <Select
          allowClear
          className="apps-manage-filter"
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
          className="apps-manage-filter"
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
        <Select
          allowClear
          className="apps-manage-filter"
          value={ownerScope}
          placeholder={intl.formatMessage({ id: 'resources.scope.label' })}
          options={RESOURCE_SCOPE_OPTIONS.map((item) => ({
            value: item,
            label: intl.formatMessage({
              id:
                RESOURCE_SCOPE_LABEL_KEYS[item] ??
                RESOURCE_SCOPE_UNKNOWN_LABEL_KEY,
            }),
          }))}
          onChange={(value?: string) => {
            setOwnerScope(value);
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
        <span className="apps-manage-toolbar-switch">
          <Switch
            checked={includeSystem}
            onChange={(checked) => {
              setIncludeSystem(checked);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          <span>{intl.formatMessage({ id: 'apps.includeSystem' })}</span>
        </span>
      </div>

      <div className="color-card">{renderTable()}</div>

      <ApplicationFormModal
        open={editorOpen}
        app={editing}
        allowedOwnerScopes={[
          editing
            ? normalizeApplicationOwnerScope(editing.ownerScope) ??
              RESOURCE_SCOPE.USER
            : RESOURCE_SCOPE.USER,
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
