import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Input,
  type TableProps,
} from 'antd';
import { useEffect, useState } from 'react';
import {
  ResourceScopeBadge,
  normalizeResourceScope,
} from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { COMMON_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { isInheritedResourceScope, useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { ApiKeyModal } from './ApiKeyModal';
import { ProviderFormModal } from './ProviderFormModal';
import {
  MODELS_PROVIDER_PAGE_SIZE,
  MODELS_VIEW,
  type ModelsView,
} from '../models.constants';
import {
  invalidateModelsQueries,
  providerPageQueryKey,
  resolveModelPermissions,
  type ModelProviderRecord,
} from '../modelsModel';

export interface ProviderPanelProps {
  mode: ModelsView;
  scope: string;
  readOnly?: boolean;
}

export function ProviderPanel({
  mode,
  scope,
  readOnly = false,
}: ProviderPanelProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const perms = resolveModelPermissions(permissions, scope, readOnly);
  const inheritedReadOnly = readOnly && isInheritedResourceScope(scope, orgContext);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] =
    useState<ModelProviderRecord | null>(null);
  const [keysProvider, setKeysProvider] = useState<ModelProviderRecord | null>(
    null,
  );

  useEffect(() => {
    setPage(PAGINATION.DEFAULT_PAGE);
    setKeyword('');
  }, [scope, tenantId]);

  const providersQuery = useQuery({
    queryKey: providerPageQueryKey(tenantId, scope, page, keyword),
    queryFn: ({ signal }) =>
      modelApi.providerPage(
        {
          page,
          size: MODELS_PROVIDER_PAGE_SIZE,
          scope,
          keyword: keyword || undefined,
        },
        { signal },
      ),
  });

  const providerRecords = (providersQuery.data?.records ||
    []) as ModelProviderRecord[];

  const invalidateModelData = () => {
    invalidateModelsQueries(queryClient, tenantId, scope);
  };

  const openProviderModal = (record?: ModelProviderRecord) => {
    setEditingProvider(record || null);
    setProviderModalOpen(true);
  };

  const confirmDeleteProvider = (record: ModelProviderRecord) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'settings.deleteProviderTitle' }),
      content: intl.formatMessage(
        { id: 'settings.deleteProviderDesc' },
        { name: record.name },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await modelApi.deleteProvider(record.id);
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          invalidateModelData();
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

  const showActions =
    perms.canManageApiKeys ||
    perms.canUpdateProvider ||
    perms.canDeleteProvider;
  const columns: TableProps<ModelProviderRecord>['columns'] = [
    {
      title: intl.formatMessage({ id: 'common.name' }),
      dataIndex: 'name',
      render: (value: string, record: ModelProviderRecord) => (
        <div>
          <div className="inline-actions">
            <strong>{value}</strong>
            {mode === MODELS_VIEW.SHARED ? (
              <ResourceScopeBadge
                scope={
                  record.ownerScope
                    ? normalizeResourceScope(record.ownerScope)
                    : scope
                }
              />
            ) : null}
          </div>
          <div className="faint cell-sub">{record.baseUrl}</div>
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'common.status' }),
      dataIndex: 'status',
      width: 110,
      render: (value: string) => (
        <TagPill tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}>
          {intl.formatMessage({
            id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
          })}
        </TagPill>
      ),
    },
    ...(showActions
      ? [
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 220,
            render: (_: unknown, record: ModelProviderRecord) => (
              <div className="table-actions">
                {perms.canManageApiKeys ? (
                  <Button size="small" onClick={() => setKeysProvider(record)}>
                    {intl.formatMessage({ id: 'settings.apiKeys' })}
                  </Button>
                ) : null}
                {perms.canUpdateProvider ? (
                  <Button size="small" onClick={() => openProviderModal(record)}>
                    {intl.formatMessage({ id: 'common.edit' })}
                  </Button>
                ) : null}
                {perms.canDeleteProvider ? (
                  <Button
                    size="small"
                    danger
                    onClick={() => confirmDeleteProvider(record)}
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
    <section className="models-panel">
      <div className="section-title models-panel-head">
        <div className="inline-actions">
          <span>{intl.formatMessage({ id: 'models.providers' })}</span>
          <ResourceScopeBadge
            scope={scope}
            readOnlyInherited={inheritedReadOnly}
          />
          {readOnly && !inheritedReadOnly ? (
            <TagPill>{intl.formatMessage({ id: 'settingsModels.readOnly' })}</TagPill>
          ) : null}
        </div>
        <div className="inline-actions">
          <Input.Search
            size="small"
            allowClear
            className="models-toolbar-search"
            placeholder={intl.formatMessage({ id: 'common.search' })}
            onSearch={(value) => {
              setKeyword(value.trim());
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
          {perms.canCreateProvider ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openProviderModal()}
            >
              {intl.formatMessage({ id: 'common.create' })}
            </Button>
          ) : null}
        </div>
      </div>
      <DataTable
        rowKey="id"
        loading={providersQuery.isLoading}
        dataSource={providerRecords}
        locale={{
          emptyText: intl.formatMessage({ id: 'models.providersEmpty' }),
        }}
        columns={columns}
      />
      <BackendPagination
        page={page}
        pageSize={MODELS_PROVIDER_PAGE_SIZE}
        total={providersQuery.data?.total || 0}
        onChange={(next) => setPage(next)}
      />
      <ProviderFormModal
        open={providerModalOpen}
        provider={editingProvider}
        mode={mode}
        scope={scope}
        readOnly={readOnly}
        onCancel={() => setProviderModalOpen(false)}
        onSuccess={() => {
          setProviderModalOpen(false);
          invalidateModelData();
        }}
      />
      <ApiKeyModal
        open={Boolean(keysProvider)}
        provider={keysProvider}
        scope={scope}
        readOnly={readOnly}
        onClose={() => setKeysProvider(null)}
        onMutated={invalidateModelData}
      />
    </section>
  );
}
