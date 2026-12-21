import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { EntityNameCell } from '@/features/platform-admin/components/EntityNameCell';
import { StatusTag } from '@/features/platform-admin/components/StatusTag';
import {
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
  SEARCH_INPUT_WIDTH,
} from '@/features/platform-admin/constants';
import type { IdentityProvider } from '@/features/platform-admin/types';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { IdentityProviderEditorModal } from './IdentityProviderEditorModal';

export function IdentityProviderManagement({
  mode = 'platform',
}: {
  mode?: 'platform' | 'enterprise';
}) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<IdentityProvider | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const isEnterpriseMode = mode === 'enterprise';
  const canCreate = hasPermission(
    permissions,
    isEnterpriseMode
      ? PERMISSIONS.ADMIN_ENTERPRISE_IDENTITY_PROVIDER_CREATE
      : PERMISSIONS.ADMIN_IDENTITY_PROVIDER_CREATE,
  );
  const canUpdate = hasPermission(
    permissions,
    isEnterpriseMode
      ? PERMISSIONS.ADMIN_ENTERPRISE_IDENTITY_PROVIDER_UPDATE
      : PERMISSIONS.ADMIN_IDENTITY_PROVIDER_UPDATE,
  );
  const canDelete = hasPermission(
    permissions,
    isEnterpriseMode
      ? PERMISSIONS.ADMIN_ENTERPRISE_IDENTITY_PROVIDER_DELETE
      : PERMISSIONS.ADMIN_IDENTITY_PROVIDER_DELETE,
  );

  const providersQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.IDENTITY_PROVIDERS,
      page,
      keyword,
    ),
    queryFn: () =>
      adminApi.identityProvidersPage({
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
  });
  const providers = (providersQuery.data?.records || []) as IdentityProvider[];
  const total = providersQuery.data?.total || 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: platformAdminQueryKey(
        tenantId,
        PLATFORM_ADMIN_QUERY_KEYS.IDENTITY_PROVIDERS,
      ),
    });
  };

  const toggleEnabled = async (record: IdentityProvider) => {
    setBusyId(record.id);
    try {
      await adminApi.setIdentityProviderEnabled(record.id, !record.enabled);
      message.success(intl.formatMessage({ id: 'platformAdmin.saved' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'platformAdmin.actionFailed' }),
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const testConnection = async (record: IdentityProvider) => {
    setBusyId(record.id);
    try {
      await adminApi.testIdentityProvider(record.id);
      message.success(
        intl.formatMessage({
          id: 'platformAdmin.identityProvider.testSuccess',
        }),
      );
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({
            id: 'platformAdmin.identityProvider.testFailed',
          }),
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const removeProvider = (record: IdentityProvider) => {
    modal.confirm({
      title: intl.formatMessage({
        id: 'platformAdmin.identityProvider.deleteTitle',
      }),
      content: intl.formatMessage(
        { id: 'platformAdmin.identityProvider.deleteDesc' },
        { name: record.name || record.code },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await adminApi.deleteIdentityProvider(record.id);
          message.success(intl.formatMessage({ id: 'platformAdmin.deleted' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'platformAdmin.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  return (
    <>
      <div className="platform-admin-toolbar">
        <Input.Search
          size="small"
          allowClear
          style={{ width: SEARCH_INPUT_WIDTH }}
          placeholder={intl.formatMessage({ id: 'common.search' })}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
        <div className="inline-actions">
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={providersQuery.isFetching}
            onClick={() => void providersQuery.refetch()}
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
              {intl.formatMessage({ id: 'common.create' })}
            </Button>
          ) : null}
        </div>
      </div>

      <QueryFeedback
        error={providersQuery.error}
        onRetry={() => void providersQuery.refetch()}
      >
        <div className="color-card">
          <DataTable
            rowKey="id"
            loading={providersQuery.isLoading}
            dataSource={providers}
            locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
            columns={[
              {
                title: intl.formatMessage({ id: 'common.name' }),
                dataIndex: 'name',
                render: (value: string, record: IdentityProvider) => (
                  <EntityNameCell
                    title={value}
                    subtitle={
                      isEnterpriseMode
                        ? record.code
                        : [record.code, record.tenantName]
                            .filter(Boolean)
                            .join(' · ')
                    }
                  />
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.type' }),
                dataIndex: 'type',
                width: 90,
                render: (value?: string | null) =>
                  value ? <TagPill tone="blue">{value}</TagPill> : '-',
              },
              {
                title: intl.formatMessage({
                  id: 'platformAdmin.identityProvider.issuer',
                }),
                dataIndex: 'issuer',
                render: (value?: string | null) => (
                  <span className="platform-admin-code">{value || '-'}</span>
                ),
              },
              {
                title: intl.formatMessage({
                  id: 'platformAdmin.identityProvider.clientId',
                }),
                dataIndex: 'clientId',
                width: 160,
                render: (value?: string | null) => value || '-',
              },
              {
                title: intl.formatMessage({
                  id: 'platformAdmin.identityProvider.secretColumn',
                }),
                dataIndex: 'hasSecret',
                width: 110,
                render: (value?: boolean | null) => (
                  <TagPill tone={value ? 'green' : 'default'}>
                    {intl.formatMessage({
                      id: value ? 'common.yes' : 'common.no',
                    })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({
                  id: 'platformAdmin.identityProvider.defaultOrg',
                }),
                dataIndex: 'defaultOrgName',
                width: 140,
                render: (value?: string | null) => value || '-',
              },
              {
                title: intl.formatMessage({ id: 'common.status' }),
                dataIndex: 'enabled',
                width: 110,
                render: (value?: boolean | null) => (
                  <StatusTag status={value ? 'ENABLED' : 'DISABLED'} />
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 280,
                render: (_: unknown, record: IdentityProvider) => (
                  <div className="table-actions">
                    {canUpdate ? (
                      <>
                        <Button
                          size="small"
                          onClick={() => {
                            setEditing(record);
                            setEditorOpen(true);
                          }}
                        >
                          {intl.formatMessage({ id: 'common.edit' })}
                        </Button>
                        <Button
                          size="small"
                          loading={busyId === record.id}
                          onClick={() => void toggleEnabled(record)}
                        >
                          {intl.formatMessage({
                            id: record.enabled
                              ? 'platformAdmin.disable'
                              : 'platformAdmin.enable',
                          })}
                        </Button>
                      </>
                    ) : null}
                    <Button
                      size="small"
                      loading={busyId === record.id}
                      onClick={() => void testConnection(record)}
                    >
                      {intl.formatMessage({ id: 'common.test' })}
                    </Button>
                    {canDelete ? (
                      <Button
                        size="small"
                        danger
                        onClick={() => removeProvider(record)}
                      >
                        {intl.formatMessage({ id: 'common.delete' })}
                      </Button>
                    ) : null}
                  </div>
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
        </div>
      </QueryFeedback>

      <IdentityProviderEditorModal
        open={editorOpen}
        editing={editing}
        onClose={() => setEditorOpen(false)}
        mode={mode}
      />
    </>
  );
}
