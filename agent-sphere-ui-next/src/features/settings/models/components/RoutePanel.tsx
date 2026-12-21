import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, type TableProps } from 'antd';
import { useEffect, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { COMMON_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { isInheritedResourceScope, useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { RouteFormModal } from './RouteFormModal';
import type { ModelsView } from '../models.constants';
import {
  buildProviderOptions,
  buildRouteOptions,
  invalidateModelsQueries,
  providerOptionsQueryKey,
  resolveModelPermissions,
  routesQueryKey,
  type ModelRouteRecord,
} from '../modelsModel';

export interface RoutePanelProps {
  mode: ModelsView;
  scope: string;
  readOnly?: boolean;
}

export function RoutePanel({
  mode,
  scope,
  readOnly = false,
}: RoutePanelProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const perms = resolveModelPermissions(permissions, scope, readOnly);
  const inheritedReadOnly = readOnly && isInheritedResourceScope(scope, orgContext);
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<ModelRouteRecord | null>(
    null,
  );

  useEffect(() => {
    setRouteModalOpen(false);
    setEditingRoute(null);
  }, [scope, tenantId]);

  const routesQuery = useQuery({
    queryKey: routesQueryKey(tenantId, scope),
    queryFn: ({ signal }) => modelApi.routes({ scope }, { signal }),
  });

  const providerOptionsQuery = useQuery({
    queryKey: providerOptionsQueryKey(tenantId, scope),
    queryFn: ({ signal }) =>
      modelApi.providers(undefined, { signal, scope }),
    enabled: !readOnly && (perms.canCreateRoute || perms.canUpdateRoute),
  });

  const routes = (routesQuery.data || []) as ModelRouteRecord[];
  const providerOptions = buildProviderOptions(providerOptionsQuery.data || []);
  const routeOptions = buildRouteOptions(routes);

  const invalidateModelData = () => {
    invalidateModelsQueries(queryClient, tenantId, scope);
  };

  const openRouteModal = (record?: ModelRouteRecord) => {
    setEditingRoute(record || null);
    setRouteModalOpen(true);
  };

  const setDefaultRoute = async (record: ModelRouteRecord) => {
    try {
      await modelApi.setDefaultRoute(record.id);
      message.success(intl.formatMessage({ id: 'models.defaultUpdated' }));
      invalidateModelData();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    }
  };

  const confirmDeleteRoute = (record: ModelRouteRecord) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'settings.deleteRouteTitle' }),
      content: intl.formatMessage(
        { id: 'settings.deleteRouteDesc' },
        { name: record.modelName },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await modelApi.deleteRoute(record.id);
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
    perms.canUpdateRoute || perms.canDeleteRoute;
  const columns: TableProps<ModelRouteRecord>['columns'] = [
    {
      title: intl.formatMessage({ id: 'common.name' }),
      dataIndex: 'modelName',
      render: (value: string, record: ModelRouteRecord) => (
        <div>
          <strong>{value}</strong>
          <div className="faint cell-sub">
            {record.providerName || `#${record.providerId}`}
          </div>
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'models.limits' }),
      render: (_: unknown, record: ModelRouteRecord) => (
        <span className="faint">
          {record.maxInputTokens} / {record.maxOutputTokens}
        </span>
      ),
    },
    {
      title: intl.formatMessage({ id: 'common.status' }),
      dataIndex: 'status',
      width: 170,
      render: (value: string, record: ModelRouteRecord) => (
        <div className="inline-actions">
          <TagPill tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}>
            {intl.formatMessage({
              id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
            })}
          </TagPill>
          {record.isDefault ? (
            <TagPill tone="blue">
              {intl.formatMessage({ id: 'models.default' })}
            </TagPill>
          ) : null}
        </div>
      ),
    },
    ...(showActions
      ? [
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 220,
            render: (_: unknown, record: ModelRouteRecord) => (
              <div className="table-actions">
                {perms.canUpdateRoute && !record.isDefault ? (
                  <Button
                    size="small"
                    onClick={() => void setDefaultRoute(record)}
                  >
                    {intl.formatMessage({ id: 'models.setDefault' })}
                  </Button>
                ) : null}
                {perms.canUpdateRoute ? (
                  <Button size="small" onClick={() => openRouteModal(record)}>
                    {intl.formatMessage({ id: 'common.edit' })}
                  </Button>
                ) : null}
                {perms.canDeleteRoute && !record.isDefault ? (
                  <Button
                    size="small"
                    danger
                    onClick={() => confirmDeleteRoute(record)}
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
          <span>{intl.formatMessage({ id: 'models.routes' })}</span>
          <ResourceScopeBadge
            scope={scope}
            readOnlyInherited={inheritedReadOnly}
          />
          {readOnly && !inheritedReadOnly ? (
            <TagPill>{intl.formatMessage({ id: 'settingsModels.readOnly' })}</TagPill>
          ) : null}
        </div>
        <div className="inline-actions">
          {perms.canCreateRoute ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openRouteModal()}
            >
              {intl.formatMessage({ id: 'common.create' })}
            </Button>
          ) : null}
        </div>
      </div>
      <DataTable
        rowKey="id"
        loading={routesQuery.isLoading}
        dataSource={routes}
        locale={{
          emptyText: intl.formatMessage({ id: 'models.routesEmpty' }),
        }}
        columns={columns}
      />
      <RouteFormModal
        open={routeModalOpen}
        route={editingRoute}
        mode={mode}
        scope={scope}
        providerOptions={providerOptions}
        routeOptions={routeOptions}
        readOnly={readOnly}
        onCancel={() => setRouteModalOpen(false)}
        onSuccess={() => {
          setRouteModalOpen(false);
          invalidateModelData();
        }}
      />
    </section>
  );
}
