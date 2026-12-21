import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Select, Switch } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { toErrorMessage } from '@/services/http';
import { ApplicationFormModal } from './ApplicationFormModal';
import { ApplicationsErrorState } from './ErrorState';
import { ManageMembersModal } from './ManageMembersModal';
import { ManageScenesModal } from './ManageScenesModal';
import {
  APPLICATION_STATUS_OPTIONS,
  APPLICATION_VISIBILITY,
  APPLICATION_VISIBILITY_OPTIONS,
  applicationTypeLabelKey,
  canDeleteApplication,
  canEditApplication,
  canToggleApplicationStatus,
  MANAGEMENT_APP_TYPE_OPTIONS,
  nextToggleStatus,
  statusValueLabelKey,
  visibilityLabelKey,
} from './model';
import { applicationQueryKeys } from './queryKeys';
import type { ApplicationVO } from './types';

export function ManageAppsTab() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions, user } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [appType, setAppType] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [visibility, setVisibility] = useState<string>();
  const [ownerScope, setOwnerScope] = useState<string>();
  const [includeSystem, setIncludeSystem] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationVO | null>(null);
  const [sceneTarget, setSceneTarget] = useState<ApplicationVO | null>(null);
  const [memberTarget, setMemberTarget] = useState<ApplicationVO | null>(null);
  const [busyStatusId, setBusyStatusId] = useState<number | null>(null);

  const canManageTenant = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_TENANT_MANAGE,
  );
  const canCreate = hasPermission(permissions, PERMISSIONS.APPLICATION_CREATE);
  const canUpdate = hasPermission(permissions, PERMISSIONS.APPLICATION_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.APPLICATION_DELETE);
  const canReadScenes = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_SCENE_READ,
  );

  const appsQuery = useQuery({
    queryKey: applicationQueryKeys.manage(
      tenantId,
      page,
      keyword,
      appType,
      status,
      visibility,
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
        visibility: visibility || undefined,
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
              title: intl.formatMessage({ id: 'apps.visibility' }),
              dataIndex: 'visibility',
              width: 130,
              render: (value: string | undefined) => (
                <TagPill
                  tone={
                    value === APPLICATION_VISIBILITY.TENANT ? 'teal' : 'default'
                  }
                >
                  {intl.formatMessage({ id: visibilityLabelKey(value) })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'apps.ownerScope' }),
              dataIndex: 'ownerScope',
              width: 130,
              render: (value: string | undefined) => (
                <TagPill
                  tone={value === RESOURCE_SCOPE.USER ? 'default' : 'blue'}
                >
                  {intl.formatMessage({
                    id: `apps.scope.${value || RESOURCE_SCOPE.USER}`,
                  })}
                </TagPill>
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
              width: 320,
              render: (_: unknown, record: ApplicationVO) => {
                const editable = canEditApplication(record, {
                  canUpdate,
                  canManageTenant,
                  userId: user?.id,
                });
                const toggleable = canToggleApplicationStatus(record, {
                  canUpdate,
                  canManageTenant,
                  userId: user?.id,
                });
                const removable = canDeleteApplication(record, canDelete);
                return (
                  <div className="table-actions">
                    {canReadScenes ? (
                      <Button
                        size="small"
                        onClick={() => setSceneTarget(record)}
                      >
                        {intl.formatMessage({ id: 'apps.scenes' })}
                      </Button>
                    ) : null}
                    <Button
                      size="small"
                      onClick={() => setMemberTarget(record)}
                    >
                      {intl.formatMessage({ id: 'apps.members' })}
                    </Button>
                    {editable ? (
                      <Button
                        size="small"
                        onClick={() => {
                          setEditing(record);
                          setEditorOpen(true);
                        }}
                      >
                        {intl.formatMessage({ id: 'common.edit' })}
                      </Button>
                    ) : null}
                    {toggleable ? (
                      <Button
                        size="small"
                        loading={busyStatusId === record.id}
                        disabled={
                          busyStatusId !== null && busyStatusId !== record.id
                        }
                        onClick={() => void toggleStatus(record)}
                      >
                        {intl.formatMessage({
                          id:
                            record.status === APPLICATION_STATUS.ACTIVE
                              ? 'apps.disable'
                              : 'apps.enable',
                        })}
                      </Button>
                    ) : null}
                    {removable ? (
                      <Button
                        size="small"
                        danger
                        onClick={() => removeApp(record)}
                      >
                        {intl.formatMessage({ id: 'common.delete' })}
                      </Button>
                    ) : null}
                  </div>
                );
              },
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
          value={visibility}
          placeholder={intl.formatMessage({ id: 'apps.filterVisibility' })}
          options={APPLICATION_VISIBILITY_OPTIONS.map((item) => ({
            value: item,
            label: intl.formatMessage({ id: visibilityLabelKey(item) }),
          }))}
          onChange={(value?: string) => {
            setVisibility(value);
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
        <Select
          allowClear
          className="apps-manage-filter"
          value={ownerScope}
          placeholder={intl.formatMessage({ id: 'apps.filterOwnerScope' })}
          options={[
            RESOURCE_SCOPE.USER,
            RESOURCE_SCOPE.ENTERPRISE,
            RESOURCE_SCOPE.ORGANIZATION,
            RESOURCE_SCOPE.PLATFORM,
          ].map((item) => ({
            value: item,
            label: intl.formatMessage({ id: `apps.scope.${item}` }),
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
        canManageTenant={canManageTenant}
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
