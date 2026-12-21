import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  COMMON_STATUS,
  COMPLETION_PROTOCOL,
  COMPLETION_PROTOCOL_OPTIONS,
  REASONING_SETTING,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import {
  isInheritedResourceScope,
  resolveResourceScopes,
  useCurrentOrgContext,
} from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';

const REASONING_LEVEL_OPTIONS = [
  'minimal',
  'low',
  'medium',
  'high',
  'max',
] as const;
const TOKEN_UNIT = 1000;
const FORM_DEFAULT_WEIGHT = 100;
const FORM_DEFAULT_RESERVE_RATIO = 0.2;

interface RouteFormValues {
  providerId: number;
  modelName: string;
  weight?: number;
  fallbackIds?: number[];
  maxInputTokens: number;
  maxOutputTokens: number;
  supportsAttachment?: boolean;
  completionProtocol?: string;
  reasoningSetting?: string;
  reasoningLevels?: string[];
  reasoningAnswerReserveRatio?: number;
  isDefault?: boolean;
}

function parseReasoningLevels(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function ModelsSettings() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [scope, setScope] = useState<string>(RESOURCE_SCOPE.USER);
  const [providerPage, setProviderPage] = useState<number>(
    PAGINATION.DEFAULT_PAGE,
  );
  const [providerKeyword, setProviderKeyword] = useState('');
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<any>(null);
  const [keysProvider, setKeysProvider] = useState<any>(null);
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<any>(null);
  const [providerForm] = Form.useForm();
  const [routeForm] = Form.useForm();
  const [keyForm] = Form.useForm();

  const canTenantProvider =
    hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_TENANT) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_CREATE) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_CREATE);
  const scopeTabs = useMemo(
    () => resolveResourceScopes(orgContext, canTenantProvider),
    [
      canTenantProvider,
      orgContext.isEnterprise,
      orgContext.isOrganization,
      orgContext.isPlatform,
    ],
  );
  const inheritedScope = isInheritedResourceScope(scope, orgContext);
  const canCreateProvider =
    !inheritedScope &&
    (scope === RESOURCE_SCOPE.USER
      ? hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_CREATE)
      : canTenantProvider);
  const canUpdateProvider = hasPermission(
    permissions,
    PERMISSIONS.MODEL_PROVIDER_UPDATE,
  );
  const canDeleteProvider = hasPermission(
    permissions,
    PERMISSIONS.MODEL_PROVIDER_DELETE,
  );
  const canCreateRoute = hasPermission(
    permissions,
    PERMISSIONS.MODEL_ROUTE_CREATE,
  );
  const canUpdateRoute = hasPermission(
    permissions,
    PERMISSIONS.MODEL_ROUTE_UPDATE,
  );
  const canDeleteRoute = hasPermission(
    permissions,
    PERMISSIONS.MODEL_ROUTE_DELETE,
  );

  const providersQuery = useQuery({
    queryKey: settingsQueryKeys.providers(
      tenantId,
      scope,
      providerPage,
      providerKeyword,
    ),
    queryFn: ({ signal }) =>
      modelApi.providerPage(
        {
          page: providerPage,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          scope,
          keyword: providerKeyword || undefined,
        },
        { signal },
      ),
  });
  const allProvidersQuery = useQuery({
    queryKey: settingsQueryKeys.providerOptions(tenantId),
    queryFn: ({ signal }) => modelApi.providers(undefined, { signal }),
  });
  const routesQuery = useQuery({
    queryKey: settingsQueryKeys.routes(tenantId),
    queryFn: ({ signal }) => modelApi.routes({}, { signal }),
  });
  const keysQuery = useQuery({
    queryKey: settingsQueryKeys.apiKeys(tenantId, keysProvider?.id),
    queryFn: ({ signal }) =>
      modelApi.apiKeys(keysProvider.id, undefined, { signal }),
    enabled: Boolean(keysProvider?.id),
  });

  const providerRecords = providersQuery.data?.records || [];
  const providerOptions = useMemo(
    () =>
      (allProvidersQuery.data || []).map((item: any) => ({
        value: item.id,
        label: item.name,
      })),
    [allProvidersQuery.data],
  );

  const invalidateModelData = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.providersPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.providerOptions(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.routes(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.apiKeys(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.routeOptions(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.modelProviders(tenantId),
    });
  };

  const openProviderModal = (record?: any) => {
    setEditingProvider(record || null);
    setProviderModalOpen(true);
  };

  useEffect(() => {
    if (!providerModalOpen) return;
    providerForm.resetFields();
    providerForm.setFieldsValue(
      editingProvider
        ? {
            name: editingProvider.name,
            baseUrl: editingProvider.baseUrl,
            config: editingProvider.config,
          }
        : {},
    );
  }, [editingProvider, providerForm, providerModalOpen]);

  const openRouteModal = (record?: any) => {
    setEditingRoute(record || null);
    setRouteModalOpen(true);
  };

  useEffect(() => {
    if (!routeModalOpen) return;
    routeForm.resetFields();
    if (editingRoute) {
      routeForm.setFieldsValue({
        providerId: editingRoute.providerId,
        modelName: editingRoute.modelName,
        weight: editingRoute.weight ?? FORM_DEFAULT_WEIGHT,
        fallbackIds: editingRoute.fallbackIds
          ? String(editingRoute.fallbackIds)
              .split(',')
              .map((item) => Number(item))
              .filter((item) => Number.isFinite(item))
          : [],
        maxInputTokens:
          Math.round((editingRoute.maxInputTokens || 0) / TOKEN_UNIT) ||
          undefined,
        maxOutputTokens:
          Math.round((editingRoute.maxOutputTokens || 0) / TOKEN_UNIT) ||
          undefined,
        supportsAttachment: Boolean(editingRoute.supportsAttachment),
        completionProtocol:
          editingRoute.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
        reasoningSetting:
          editingRoute.reasoningSupported === true
            ? REASONING_SETTING.ENABLED
            : editingRoute.reasoningSupported === false
              ? REASONING_SETTING.DISABLED
              : REASONING_SETTING.INHERIT,
        reasoningLevels: parseReasoningLevels(editingRoute.reasoningLevels),
        reasoningAnswerReserveRatio:
          editingRoute.reasoningAnswerReserveRatio ??
          FORM_DEFAULT_RESERVE_RATIO,
        isDefault: Boolean(editingRoute.isDefault),
      });
    } else {
      routeForm.setFieldsValue({
        weight: FORM_DEFAULT_WEIGHT,
        completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
        reasoningSetting: REASONING_SETTING.INHERIT,
        reasoningLevels: [],
        reasoningAnswerReserveRatio: FORM_DEFAULT_RESERVE_RATIO,
        supportsAttachment: true,
        isDefault: false,
      });
    }
  }, [editingRoute, routeForm, routeModalOpen]);

  const submitProvider = async () => {
    try {
      const values = await providerForm.validateFields();
      if (editingProvider) {
        await modelApi.updateProvider(editingProvider.id, values);
        message.success(intl.formatMessage({ id: 'settings.updated' }));
      } else {
        await modelApi.createProvider(values, scope);
        message.success(intl.formatMessage({ id: 'settings.created' }));
      }
      setProviderModalOpen(false);
      invalidateModelData();
    } catch (error) {
      if (error instanceof Error)
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
    }
  };

  const submitRoute = async () => {
    try {
      const values = (await routeForm.validateFields()) as RouteFormValues;
      const reasoningSupported =
        values.reasoningSetting === REASONING_SETTING.ENABLED
          ? true
          : values.reasoningSetting === REASONING_SETTING.DISABLED
            ? false
            : null;
      const payload = {
        providerId: values.providerId,
        modelName: values.modelName,
        weight: values.weight ?? FORM_DEFAULT_WEIGHT,
        fallbackIds: values.fallbackIds?.length
          ? values.fallbackIds.join(',')
          : undefined,
        maxInputTokens: Math.round(values.maxInputTokens * TOKEN_UNIT),
        maxOutputTokens: Math.round(values.maxOutputTokens * TOKEN_UNIT),
        supportsAttachment: Boolean(values.supportsAttachment),
        completionProtocol:
          values.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
        reasoningSupported,
        reasoningMode: reasoningSupported === true ? 'levels' : undefined,
        reasoningLevels:
          reasoningSupported === true && values.reasoningLevels?.length
            ? JSON.stringify(values.reasoningLevels)
            : undefined,
        reasoningAnswerReserveRatio:
          reasoningSupported === true
            ? values.reasoningAnswerReserveRatio
            : undefined,
        isDefault: Boolean(values.isDefault),
      };
      if (editingRoute) {
        await modelApi.updateRoute(editingRoute.id, payload);
      } else {
        await modelApi.createRoute(payload);
      }
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      setRouteModalOpen(false);
      invalidateModelData();
    } catch (error) {
      if (error instanceof Error)
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
    }
  };

  const submitApiKey = async () => {
    try {
      const values = await keyForm.validateFields();
      await modelApi.createApiKey({
        providerId: keysProvider.id,
        alias: values.alias || undefined,
        keyValue: values.keyValue,
      });
      keyForm.resetFields();
      message.success(intl.formatMessage({ id: 'settings.apiKeyCreated' }));
      invalidateModelData();
    } catch (error) {
      if (error instanceof Error)
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
    }
  };

  const confirmDeleteProvider = (record: any) => {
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

  const confirmDeleteRoute = (record: any) => {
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

  return (
    <div className="settings-split">
      <section className="settings-split-pane">
        <div className="settings-split-head">
          <h3>{intl.formatMessage({ id: 'settings.models' })}</h3>
          <p>{intl.formatMessage({ id: 'settings.modelsDesc' })}</p>

          <div className="section-title">
            <span>{intl.formatMessage({ id: 'models.providers' })}</span>
            <div className="inline-actions">
              {scopeTabs.length > 1 ? (
                <div className="pill-tabs">
                  {scopeTabs.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={scope === item ? 'active' : ''}
                      onClick={() => {
                        setScope(item);
                        setProviderPage(PAGINATION.DEFAULT_PAGE);
                      }}
                    >
                      {intl.formatMessage({ id: `models.scope.${item}` })}
                    </button>
                  ))}
                </div>
              ) : null}
              {inheritedScope ? (
                <TagPill tone="default">
                  {intl.formatMessage({
                    id: 'models.scope.readOnlyInherited',
                  })}
                </TagPill>
              ) : null}
              <Input.Search
                size="small"
                allowClear
                style={{ width: 180 }}
                placeholder={intl.formatMessage({ id: 'common.search' })}
                onSearch={(value) => {
                  setProviderKeyword(value.trim());
                  setProviderPage(PAGINATION.DEFAULT_PAGE);
                }}
              />
              {canCreateProvider ? (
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
        </div>
        <div className="settings-split-scroll">
          <DataTable
            rowKey="id"
            loading={providersQuery.isLoading}
            dataSource={providerRecords}
            locale={{
              emptyText: intl.formatMessage({ id: 'models.providersEmpty' }),
            }}
            columns={[
              {
                title: intl.formatMessage({ id: 'common.name' }),
                dataIndex: 'name',
                render: (value: string, record: any) => (
                  <div>
                    <strong>{value}</strong>
                    <div className="faint cell-sub">{record.baseUrl}</div>
                  </div>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.status' }),
                dataIndex: 'status',
                width: 110,
                render: (value: string) => (
                  <TagPill
                    tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}
                  >
                    {intl.formatMessage({
                      id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
                    })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 220,
                render: (_: unknown, record: any) => {
                  const readOnlyRecord = isInheritedResourceScope(
                    record.ownerScope,
                    orgContext,
                  );
                  return (
                    <div className="table-actions">
                      {!readOnlyRecord ? (
                        <>
                          <Button
                            size="small"
                            onClick={() => setKeysProvider(record)}
                          >
                            {intl.formatMessage({ id: 'settings.apiKeys' })}
                          </Button>
                          {canUpdateProvider ? (
                            <Button
                              size="small"
                              onClick={() => openProviderModal(record)}
                            >
                              {intl.formatMessage({ id: 'common.edit' })}
                            </Button>
                          ) : null}
                          {canDeleteProvider ? (
                            <Button
                              size="small"
                              danger
                              onClick={() => confirmDeleteProvider(record)}
                            >
                              {intl.formatMessage({ id: 'common.delete' })}
                            </Button>
                          ) : null}
                        </>
                      ) : (
                        <span className="faint">
                          {intl.formatMessage({
                            id: 'models.scope.readOnlyInherited',
                          })}
                        </span>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
        <BackendPagination
          page={providerPage}
          pageSize={PAGINATION.COMPACT_PAGE_SIZE}
          total={providersQuery.data?.total || 0}
          onChange={(next) => setProviderPage(next)}
        />
      </section>

      <section className="settings-split-pane">
        <div className="settings-split-head">
          <div className="section-title">
            <span>{intl.formatMessage({ id: 'models.routes' })}</span>
            {canCreateRoute ? (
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
        <div className="settings-split-scroll">
          <DataTable
            rowKey="id"
            loading={routesQuery.isLoading}
            dataSource={routesQuery.data || []}
            locale={{
              emptyText: intl.formatMessage({ id: 'models.routesEmpty' }),
            }}
            columns={[
              {
                title: intl.formatMessage({ id: 'common.name' }),
                dataIndex: 'modelName',
                render: (value: string, record: any) => (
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
                render: (_: unknown, record: any) => (
                  <span className="faint">
                    {record.maxInputTokens} / {record.maxOutputTokens}
                  </span>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.status' }),
                dataIndex: 'status',
                width: 170,
                render: (value: string, record: any) => (
                  <div className="inline-actions">
                    <TagPill
                      tone={
                        value === COMMON_STATUS.ACTIVE ? 'green' : 'default'
                      }
                    >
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
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 220,
                render: (_: unknown, record: any) => (
                  <div className="table-actions">
                    {canUpdateRoute && !record.isDefault ? (
                      <Button
                        size="small"
                        onClick={async () => {
                          try {
                            await modelApi.setDefaultRoute(record.id);
                            message.success(
                              intl.formatMessage({
                                id: 'models.defaultUpdated',
                              }),
                            );
                            invalidateModelData();
                          } catch (error) {
                            message.error(
                              toErrorMessage(
                                error,
                                intl.formatMessage({
                                  id: 'settings.saveFailed',
                                }),
                              ),
                            );
                          }
                        }}
                      >
                        {intl.formatMessage({ id: 'models.setDefault' })}
                      </Button>
                    ) : null}
                    {canUpdateRoute ? (
                      <Button
                        size="small"
                        onClick={() => openRouteModal(record)}
                      >
                        {intl.formatMessage({ id: 'common.edit' })}
                      </Button>
                    ) : null}
                    {canDeleteRoute && !record.isDefault ? (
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
            ]}
          />
        </div>
      </section>

      <Modal
        open={providerModalOpen}
        title={intl.formatMessage({
          id: editingProvider
            ? 'settings.editProvider'
            : 'settings.createProvider',
        })}
        onCancel={() => setProviderModalOpen(false)}
        onOk={() => void submitProvider()}
        destroyOnHidden
      >
        <Form form={providerForm} layout="vertical">
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'common.name' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            name="baseUrl"
            label={intl.formatMessage({ id: 'settings.baseUrl' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={500} placeholder="https://api.example.com/v1" />
          </Form.Item>
          <Form.Item
            name="config"
            label={intl.formatMessage({ id: 'settings.config' })}
          >
            <Input.TextArea rows={3} maxLength={5000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={routeModalOpen}
        title={intl.formatMessage({
          id: editingRoute ? 'settings.editRoute' : 'settings.createRoute',
        })}
        onCancel={() => setRouteModalOpen(false)}
        onOk={() => void submitRoute()}
        width={680}
        destroyOnHidden
      >
        <Form form={routeForm} layout="vertical">
          <div className="form-grid two">
            <Form.Item
              name="providerId"
              label={intl.formatMessage({ id: 'models.provider' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'settings.fieldRequired' }),
                },
              ]}
            >
              <Select
                options={providerOptions}
                showSearch
                optionFilterProp="label"
              />
            </Form.Item>
            <Form.Item
              name="modelName"
              label={intl.formatMessage({ id: 'models.model' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'settings.fieldRequired' }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="maxInputTokens"
              label={intl.formatMessage({ id: 'models.maxInputK' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'settings.fieldRequired' }),
                },
              ]}
            >
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="maxOutputTokens"
              label={intl.formatMessage({ id: 'models.maxOutputK' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'settings.fieldRequired' }),
                },
              ]}
            >
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="weight"
              label={intl.formatMessage({ id: 'models.weight' })}
            >
              <InputNumber min={0} max={1000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="fallbackIds"
              label={intl.formatMessage({ id: 'models.fallbacks' })}
            >
              <Select
                mode="multiple"
                allowClear
                options={(routesQuery.data || [])
                  .filter((item: any) => item.id !== editingRoute?.id)
                  .map((item: any) => ({
                    value: item.id,
                    label: item.modelName,
                  }))}
              />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="completionProtocol"
              label={intl.formatMessage({ id: 'models.protocol' })}
            >
              <Select
                options={COMPLETION_PROTOCOL_OPTIONS.map((item) => ({
                  value: item,
                  label: intl.formatMessage({ id: `models.protocol.${item}` }),
                }))}
              />
            </Form.Item>
            <Form.Item
              name="reasoningSetting"
              label={intl.formatMessage({ id: 'models.reasoning' })}
            >
              <Select
                options={[
                  REASONING_SETTING.INHERIT,
                  REASONING_SETTING.ENABLED,
                  REASONING_SETTING.DISABLED,
                ].map((item) => ({
                  value: item,
                  label: intl.formatMessage({ id: `models.reasoning.${item}` }),
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item
            noStyle
            shouldUpdate={(prev, next) =>
              prev.reasoningSetting !== next.reasoningSetting
            }
          >
            {({ getFieldValue }) =>
              getFieldValue('reasoningSetting') ===
              REASONING_SETTING.ENABLED ? (
                <div className="form-grid two">
                  <Form.Item
                    name="reasoningLevels"
                    label={intl.formatMessage({ id: 'models.reasoningLevels' })}
                  >
                    <Select
                      mode="multiple"
                      options={REASONING_LEVEL_OPTIONS.map((item) => ({
                        value: item,
                        label: item,
                      }))}
                    />
                  </Form.Item>
                  <Form.Item
                    name="reasoningAnswerReserveRatio"
                    label={intl.formatMessage({
                      id: 'models.reasoningReserve',
                    })}
                  >
                    <InputNumber
                      min={0}
                      max={1}
                      step={0.05}
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                </div>
              ) : null
            }
          </Form.Item>
          <div className="form-grid two">
            <Form.Item
              name="supportsAttachment"
              label={intl.formatMessage({ id: 'models.attachments' })}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
            <Form.Item
              name="isDefault"
              label={intl.formatMessage({ id: 'models.isDefault' })}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      <Modal
        open={Boolean(keysProvider)}
        title={`${keysProvider?.name || ''} · ${intl.formatMessage({ id: 'settings.apiKeys' })}`}
        onCancel={() => setKeysProvider(null)}
        footer={null}
        width={680}
        destroyOnHidden
      >
        <Form
          form={keyForm}
          layout="vertical"
          onFinish={() => void submitApiKey()}
        >
          <div className="form-grid two">
            <Form.Item
              name="alias"
              label={intl.formatMessage({ id: 'settings.apiKeyAlias' })}
            >
              <Input maxLength={255} />
            </Form.Item>
            <Form.Item
              name="keyValue"
              label={intl.formatMessage({ id: 'settings.apiKeyValue' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({ id: 'settings.fieldRequired' }),
                },
              ]}
            >
              <Input.Password maxLength={2000} />
            </Form.Item>
          </div>
          <Button type="primary" htmlType="submit" size="small">
            {intl.formatMessage({ id: 'settings.addApiKey' })}
          </Button>
        </Form>
        <div style={{ height: 14 }} />
        <DataTable
          rowKey="id"
          size="small"
          loading={keysQuery.isLoading}
          dataSource={keysQuery.data || []}
          locale={{
            emptyText: intl.formatMessage({ id: 'settings.apiKeysEmpty' }),
          }}
          columns={[
            {
              title: intl.formatMessage({ id: 'settings.apiKeyAlias' }),
              dataIndex: 'alias',
              render: (value: string) => value || '-',
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 130,
              render: (value: string, record: any) => (
                <div className="inline-actions">
                  <TagPill
                    tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}
                  >
                    {intl.formatMessage({
                      id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
                    })}
                  </TagPill>
                  {keysProvider?.apiKeyId === record.id ? (
                    <TagPill tone="blue">
                      {intl.formatMessage({ id: 'settings.activeKey' })}
                    </TagPill>
                  ) : null}
                </div>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 210,
              render: (_: unknown, record: any) => (
                <div className="table-actions">
                  <Button
                    size="small"
                    onClick={async () => {
                      try {
                        const nextKeyId =
                          keysProvider?.apiKeyId === record.id
                            ? null
                            : record.id;
                        await modelApi.setActiveKey(keysProvider.id, nextKeyId);
                        message.success(
                          intl.formatMessage({ id: 'settings.saved' }),
                        );
                        setKeysProvider((current: any) =>
                          current
                            ? { ...current, apiKeyId: nextKeyId }
                            : current,
                        );
                        invalidateModelData();
                      } catch (error) {
                        message.error(
                          toErrorMessage(
                            error,
                            intl.formatMessage({ id: 'settings.saveFailed' }),
                          ),
                        );
                      }
                    }}
                  >
                    {intl.formatMessage({
                      id:
                        keysProvider?.apiKeyId === record.id
                          ? 'settings.clearActiveKey'
                          : 'settings.useKey',
                    })}
                  </Button>
                  <Button
                    size="small"
                    danger
                    onClick={async () => {
                      try {
                        await modelApi.deleteApiKey(record.id);
                        message.success(
                          intl.formatMessage({ id: 'settings.deleted' }),
                        );
                        setKeysProvider((current: any) =>
                          current?.apiKeyId === record.id
                            ? { ...current, apiKeyId: null }
                            : current,
                        );
                        invalidateModelData();
                      } catch (error) {
                        message.error(
                          toErrorMessage(
                            error,
                            intl.formatMessage({ id: 'settings.deleteFailed' }),
                          ),
                        );
                      }
                    }}
                  >
                    {intl.formatMessage({ id: 'common.delete' })}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </Modal>
    </div>
  );
}
