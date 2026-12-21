import {
  ApiOutlined,
  BulbOutlined,
  CheckOutlined,
  CloseOutlined,
  CodeOutlined,
  DeleteOutlined,
  DesktopOutlined,
  EditOutlined,
  LinkOutlined,
  PlusOutlined,
  RobotOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl, useLocation } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Spin,
  Switch,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import {
  ACCESS_MODE_LABEL_KEYS,
  ACTIVE_INPUT_MODE,
  CAPABILITY_LABEL_KEYS,
  CAPABILITY_TYPE,
  COMMON_STATUS,
  COMPLETION_PROTOCOL,
  COMPLETION_PROTOCOL_OPTIONS,
  RESOURCE_SCOPE,
  SECURITY_LEVEL_LABEL_KEYS,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import {
  isInheritedResourceScope,
  resolveResourceScopes,
  useCurrentOrgContext,
} from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { deviceApi } from '@/services/agentSphere/devices';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';

const INSTANCE_ROLES = [
  'CHAT',
  'GROUP_ROUTER',
  'ROUTER',
  'WORKER',
  'WATCHDOG',
] as const;
const BINDABLE_TYPES = [
  CAPABILITY_TYPE.MCP,
  CAPABILITY_TYPE.SKILL,
  CAPABILITY_TYPE.CLI,
  CAPABILITY_TYPE.BUILTIN,
] as const;
const LOCAL_TOOL_BINDING_TYPE = 'local_tool';
const BINDING_TYPE_KEYS: Record<string, string> = {
  mcp: 'capabilities.bindingType.mcp',
  skill: 'capabilities.bindingType.skill',
  cli: 'capabilities.bindingType.cli',
  builtin: 'capabilities.bindingType.builtin',
  local_tool: 'capabilities.bindingType.localTool',
};
const BINDING_TYPE_BY_CAPABILITY: Record<string, string> = {
  [CAPABILITY_TYPE.MCP]: 'mcp',
  [CAPABILITY_TYPE.SKILL]: 'skill',
  [CAPABILITY_TYPE.CLI]: 'cli',
  [CAPABILITY_TYPE.BUILTIN]: 'builtin',
};
const BUILTIN_BINDING_TYPE =
  BINDING_TYPE_BY_CAPABILITY[CAPABILITY_TYPE.BUILTIN];
const BINDING_CATEGORY_ORDER = [
  'mcp',
  'skill',
  'cli',
  'builtin',
  LOCAL_TOOL_BINDING_TYPE,
] as const;

interface PendingBindingOption {
  key: string;
  type: string;
  value: string;
  label: string;
  description?: string;
  accessMode?: string;
  securityLevel?: string;
}

function bindingOptionKey(type: string, value: string): string {
  return `${type}:${value}`;
}

function bindingMatchesKeyword(keyword: string, values: unknown[]): boolean {
  const query = keyword.trim().toLowerCase();
  if (!query) return true;
  return values.some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(query),
  );
}

function bindingTypeIcon(type: unknown) {
  switch (String(type || '')) {
    case 'skill':
      return <BulbOutlined />;
    case 'cli':
      return <CodeOutlined />;
    case 'builtin':
      return <ThunderboltOutlined />;
    case LOCAL_TOOL_BINDING_TYPE:
      return <DesktopOutlined />;
    default:
      return <ApiOutlined />;
  }
}

export function InstancePage() {
  const intl = useIntl();
  const location = useLocation();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [scope, setScope] = useState<string>(RESOURCE_SCOPE.USER);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [bindingTarget, setBindingTarget] = useState<any>(null);
  const [bindingType, setBindingType] = useState<string>('mcp');
  const [boundType, setBoundType] = useState<string>('');
  const [boundKeyword, setBoundKeyword] = useState('');
  const [bindingKeyword, setBindingKeyword] = useState('');
  const [pendingBindings, setPendingBindings] = useState<
    PendingBindingOption[]
  >([]);
  const [bindingSubmitting, setBindingSubmitting] = useState(false);
  const [form] = Form.useForm();

  const canTenantScope =
    hasPermission(permissions, PERMISSIONS.INSTANCE_TENANT) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_CREATE) ||
    hasPermission(permissions, PERMISSIONS.ADMIN_ENTERPRISE_CREATE);
  const scopeTabs = useMemo(
    () => resolveResourceScopes(orgContext, canTenantScope),
    [
      canTenantScope,
      orgContext.isEnterprise,
      orgContext.isOrganization,
      orgContext.isPlatform,
    ],
  );
  const inheritedScope = isInheritedResourceScope(scope, orgContext);
  const canCreate =
    !inheritedScope &&
    hasPermission(permissions, PERMISSIONS.INSTANCE_CREATE) &&
    (scope === RESOURCE_SCOPE.USER || canTenantScope);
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

  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.page(tenantId, page, scope, keyword),
    queryFn: ({ signal }) =>
      instanceApi.page(
        {
          page,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          scope,
          keyword: keyword || undefined,
        },
        { signal },
      ),
  });
  const routesQuery = useQuery({
    queryKey: instanceQueryKeys.modelRoutes(tenantId),
    queryFn: ({ signal }) => modelApi.routes({}, { signal }),
  });
  const boundQuery = useQuery({
    queryKey: instanceQueryKeys.capabilitiesFull(tenantId, bindingTarget?.id),
    queryFn: ({ signal }) =>
      instanceApi.capabilitiesFull(bindingTarget.id, { signal }),
    enabled: Boolean(bindingTarget?.id),
  });
  const bindingOptionsQuery = useQuery({
    queryKey: instanceQueryKeys.bindingOptions(tenantId, bindingType),
    queryFn: async () => {
      const withDetails = (item: any, value: string, label: string) => ({
        value,
        label,
        description: item.description || '',
        accessMode: item.accessMode || undefined,
        securityLevel: item.securityLevel || undefined,
      });
      if (bindingType === 'mcp') {
        const pageData = await capabilityApi.mcpPage({
          page: 1,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (pageData.records || []).map((item: any) =>
          withDetails(
            { ...item, description: item.description || item.serverUrl },
            String(item.id),
            item.name,
          ),
        );
      }
      if (bindingType === 'skill') {
        const pageData = await capabilityApi.skillPage({
          page: 1,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (pageData.records || []).map((item: any) =>
          withDetails(item, String(item.id), item.name),
        );
      }
      if (bindingType === 'cli') {
        const pageData = await capabilityApi.cliPage({
          page: 1,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (pageData.records || []).map((item: any) =>
          withDetails(item, String(item.id), item.name),
        );
      }
      if (bindingType === 'builtin') {
        const rows = await capabilityApi.builtinList();
        return (rows || [])
          .filter((item: any) => item?.needConfig !== false)
          .map((item: any) =>
            withDetails(
              item,
              String(item.id),
              intl.locale === 'en-US'
                ? item.displayNameEn || item.name
                : item.displayNameCn || item.name,
            ),
          );
      }
      const rows = await deviceApi.catalog();
      return (rows || []).map((item: any) =>
        withDetails(item, String(item.name), item.displayName || item.name),
      );
    },
    enabled: Boolean(bindingTarget),
  });
  const builtinCatalogQuery = useQuery({
    queryKey: instanceQueryKeys.builtinCatalog(tenantId),
    queryFn: () => capabilityApi.builtinList(),
    enabled: Boolean(bindingTarget),
  });

  const records = instancesQuery.data?.records || [];
  const total = instancesQuery.data?.total || 0;
  const boundRows = Array.isArray(boundQuery.data) ? boundQuery.data : [];
  const builtinCatalog = Array.isArray(builtinCatalogQuery.data)
    ? builtinCatalogQuery.data
    : [];
  const autoBuiltinIds = new Set<number>(
    builtinCatalog
      .filter((item: any) => item?.needConfig === false)
      .map((item: any) => Number(item.id)),
  );
  const autoBuiltinRows = builtinCatalog
    .filter((item: any) => item?.needConfig === false)
    .map((item: any) => ({
      ...item,
      capabilityType: BUILTIN_BINDING_TYPE,
      capabilityId: item.id,
      autoIncluded: true,
    }));
  const boundKeySet = new Set<string>();
  const boundGroups: Array<{ type: string; items: any[] }> = [];
  const boundGroupMap = new Map<string, any[]>();
  for (const row of boundRows) {
    const type = String(row.capabilityType || 'unknown');
    const key =
      type === LOCAL_TOOL_BINDING_TYPE
        ? String(row.capabilityKey ?? row.name ?? '')
        : String(row.capabilityId ?? '');
    if (type && key) boundKeySet.add(bindingOptionKey(type, key));
    if (
      type === BUILTIN_BINDING_TYPE &&
      autoBuiltinIds.has(Number(row.capabilityId))
    ) {
      continue;
    }
    const items = boundGroupMap.get(type) || [];
    items.push(row);
    boundGroupMap.set(type, items);
  }
  for (const type of BINDING_CATEGORY_ORDER) {
    const manualItems = boundGroupMap.get(type) || [];
    const autoItems = type === BUILTIN_BINDING_TYPE ? autoBuiltinRows : [];
    const items = [...autoItems, ...manualItems];
    if (items.length) {
      boundGroups.push({ type, items });
      boundGroupMap.delete(type);
    }
  }
  for (const [type, items] of boundGroupMap) {
    if (items.length) boundGroups.push({ type, items });
  }
  const displayedCapabilityCount = boundGroups.reduce(
    (sum, group) => sum + group.items.length,
    0,
  );
  const activeBoundType = boundGroups.some((group) => group.type === boundType)
    ? boundType
    : boundGroups[0]?.type || '';
  const activeBoundGroup = boundGroups.find(
    (group) => group.type === activeBoundType,
  );
  const activeBoundItems = (activeBoundGroup?.items || []).filter((record) =>
    bindingMatchesKeyword(boundKeyword, [
      boundName(record),
      record.capabilityKey,
      record.name,
      record.capabilityType,
      record.toolName,
      record.description,
    ]),
  );
  const activeAutoBoundItems = activeBoundItems.filter(
    (record) => record.autoIncluded === true,
  );
  const activeManualBoundItems = activeBoundItems.filter(
    (record) => record.autoIncluded !== true,
  );
  const capabilitiesLoading =
    boundQuery.isLoading ||
    (Boolean(bindingTarget) && builtinCatalogQuery.isLoading);
  const availableOptions = bindingOptionsQuery.data || [];
  const filteredBindingOptions = availableOptions.filter((option: any) =>
    bindingMatchesKeyword(bindingKeyword, [
      option.label,
      option.description,
      option.value,
    ]),
  );
  const routeOptions = (routesQuery.data || []).map((route: any) => ({
    value: route.id,
    label: route.providerName
      ? `${route.providerName} / ${route.modelName}`
      : route.modelName,
  }));

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.pagePrefix(tenantId),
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
    setBindingType('mcp');
    setBoundType('');
    setBoundKeyword('');
    setBindingKeyword('');
    setPendingBindings([]);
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
    if (!editorOpen) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        description: editing.description,
        systemPrompt: editing.systemPrompt,
        customInstructions: editing.customInstructions,
        modelRouteId: editing.modelRouteId,
        businessType: editing.businessType,
        maxLoopCount: editing.maxLoopCount ?? 0,
        completionProtocol:
          editing.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
        instanceRole: editing.instanceRole || 'CHAT',
        activeInputMode: editing.activeInputMode || '',
        allowConsoleSession: editing.allowConsoleSession !== false,
        allowWidgetSession: Boolean(editing.allowWidgetSession),
        config: editing.config,
      });
    } else {
      form.setFieldsValue({
        maxLoopCount: 0,
        completionProtocol: COMPLETION_PROTOCOL.STRICT_FINISH,
        instanceRole: 'CHAT',
        activeInputMode: '',
        allowConsoleSession: true,
        allowWidgetSession: false,
      });
    }
  }, [editing, editorOpen, form]);

  const submitEditor = async () => {
    try {
      const values = await form.validateFields();
      const payload: Record<string, unknown> = {
        name: values.name?.trim(),
        description: values.description || undefined,
        systemPrompt: values.systemPrompt || undefined,
        customInstructions: values.customInstructions || undefined,
        businessType: values.businessType || undefined,
        maxLoopCount: values.maxLoopCount ?? 0,
        completionProtocol:
          values.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
        instanceRole: values.instanceRole || 'CHAT',
        activeInputMode: values.activeInputMode || '',
        allowConsoleSession: Boolean(values.allowConsoleSession),
        allowWidgetSession: Boolean(values.allowWidgetSession),
        config: values.config || undefined,
      };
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
          scope,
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
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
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

  const togglePendingBinding = (option: any) => {
    const value = String(option.value);
    const key = bindingOptionKey(bindingType, value);
    if (boundKeySet.has(key)) return;
    setPendingBindings((previous) => {
      if (previous.some((item) => item.key === key)) {
        return previous.filter((item) => item.key !== key);
      }
      return [
        ...previous,
        {
          key,
          type: bindingType,
          value,
          label: option.label,
          description: option.description || undefined,
          accessMode: option.accessMode || undefined,
          securityLevel: option.securityLevel || undefined,
        },
      ];
    });
  };

  const removePendingBinding = (key: string) => {
    setPendingBindings((previous) =>
      previous.filter((item) => item.key !== key),
    );
  };

  const bindSelected = async () => {
    if (!bindingTarget || !pendingBindings.length || bindingSubmitting) return;
    setBindingSubmitting(true);
    try {
      await instanceApi.bindCapabilities(
        pendingBindings.map((item) => {
          const isLocal = item.type === LOCAL_TOOL_BINDING_TYPE;
          return {
            instanceId: bindingTarget.id,
            capabilityType: item.type,
            capabilityId: isLocal ? 0 : Number(item.value),
            capabilityKey: isLocal ? item.value : undefined,
          };
        }) as any,
      );
      setPendingBindings([]);
      setBoundKeyword('');
      message.success(intl.formatMessage({ id: 'instances.bindingAdded' }));
      void queryClient.invalidateQueries({
        queryKey: instanceQueryKeys.capabilitiesFull(
          tenantId,
          bindingTarget.id,
        ),
      });
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    } finally {
      setBindingSubmitting(false);
    }
  };

  const unbind = async (binding: any) => {
    if (!bindingTarget || !binding.id) return;
    try {
      await instanceApi.unbindCapability(binding.id);
      message.success(intl.formatMessage({ id: 'instances.bindingRemoved' }));
      void queryClient.invalidateQueries({
        queryKey: instanceQueryKeys.capabilitiesFull(
          tenantId,
          bindingTarget.id,
        ),
      });
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    }
  };

  function boundName(binding: any): string {
    if (binding.capabilityType === 'builtin') {
      return intl.locale === 'en-US'
        ? binding.displayNameEn || binding.name || `#${binding.capabilityId}`
        : binding.displayNameCn || binding.name || `#${binding.capabilityId}`;
    }
    if (binding.capabilityType === LOCAL_TOOL_BINDING_TYPE) {
      return (
        binding.displayNameCn || binding.capabilityKey || binding.name || '-'
      );
    }
    return binding.name || `#${binding.capabilityId}`;
  }

  const bindingTypeOptions = [
    ...BINDABLE_TYPES.map((item) => ({
      value: BINDING_TYPE_BY_CAPABILITY[item],
      label: intl.formatMessage({ id: CAPABILITY_LABEL_KEYS[item] }),
    })),
    {
      value: LOCAL_TOOL_BINDING_TYPE,
      label: intl.formatMessage({
        id: BINDING_TYPE_KEYS[LOCAL_TOOL_BINDING_TYPE],
      }),
    },
  ];

  const renderBoundItem = (record: any) => {
    const autoIncluded = record.autoIncluded === true;
    return (
      <div
        key={String(
          autoIncluded
            ? `auto-builtin-${record.capabilityId}`
            : (record.id ??
                `${record.capabilityType}-${record.capabilityId}-${record.capabilityKey}`),
        )}
        className={`instance-binding-item ${autoIncluded ? 'is-auto' : ''}`}
      >
        <div className="instance-binding-item-main">
          <strong title={boundName(record)}>{boundName(record)}</strong>
          <div className="instance-binding-item-meta">
            {autoIncluded ? (
              <TagPill tone="green">
                {intl.formatMessage({ id: 'instances.noBindingRequired' })}
              </TagPill>
            ) : null}
            {record.accessMode ? (
              <TagPill tone="blue">
                {intl.formatMessage({
                  id:
                    ACCESS_MODE_LABEL_KEYS[record.accessMode] ||
                    'capabilities.accessReadWrite',
                })}
              </TagPill>
            ) : null}
            {record.securityLevel ? (
              <TagPill tone="amber">
                {intl.formatMessage({
                  id:
                    SECURITY_LEVEL_LABEL_KEYS[record.securityLevel] ||
                    'capabilities.securityL1',
                })}
              </TagPill>
            ) : null}
          </div>
        </div>
        {!autoIncluded && canUnbind ? (
          <button
            type="button"
            className="instance-binding-unbind"
            title={intl.formatMessage({ id: 'instances.unbind' })}
            aria-label={intl.formatMessage({ id: 'instances.unbind' })}
            onClick={() => void unbind(record)}
          >
            <CloseOutlined />
            <span>{intl.formatMessage({ id: 'instances.unbind' })}</span>
          </button>
        ) : null}
      </div>
    );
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
      {scopeTabs.length > 1 ? (
        <div className="inline-actions" style={{ marginBottom: 14 }}>
          <div className="pill-tabs">
            {scopeTabs.map((item) => (
              <button
                key={item}
                type="button"
                className={scope === item ? 'active' : ''}
                onClick={() => {
                  setScope(item);
                  setPage(PAGINATION.DEFAULT_PAGE);
                }}
              >
                {intl.formatMessage({ id: `instances.scope.${item}` })}
              </button>
            ))}
          </div>
          {inheritedScope ? (
            <TagPill tone="default">
              {intl.formatMessage({ id: 'instances.scope.readOnlyInherited' })}
            </TagPill>
          ) : null}
        </div>
      ) : null}
      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={instancesQuery.isLoading}
          dataSource={records}
          locale={{ emptyText: intl.formatMessage({ id: 'instances.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'common.name' }),
              dataIndex: 'name',
              render: (value: string, record: any) => (
                <div>
                  <div className="inline-actions">
                    <strong>{value}</strong>
                    <TagPill
                      tone={record.instanceRole === 'CHAT' ? 'blue' : 'purple'}
                    >
                      {intl.formatMessage({
                        id: `instances.role.${record.instanceRole || 'CHAT'}`,
                      })}
                    </TagPill>
                  </div>
                  <div className="faint cell-sub">
                    {record.description || record.businessType || '-'}
                  </div>
                </div>
              ),
            },
            {
              title: intl.formatMessage({ id: 'models.model' }),
              width: 220,
              render: (_: unknown, record: any) => {
                const route = (routesQuery.data || []).find(
                  (item: any) => item.id === record.modelRouteId,
                );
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
              width: 150,
              render: (_: unknown, record: any) => (
                <div className="inline-actions">
                  <TagPill
                    tone={
                      record.status === COMMON_STATUS.ACTIVE
                        ? 'green'
                        : 'default'
                    }
                  >
                    {intl.formatMessage({
                      id: `status.value.${record.status || 'UNKNOWN'}`,
                    })}
                  </TagPill>
                  <TagPill
                    tone={
                      record.ownerScope === RESOURCE_SCOPE.USER
                        ? 'default'
                        : 'blue'
                    }
                  >
                    {intl.formatMessage({
                      id: `instances.scope.${
                        RESOURCE_SCOPE[
                          record.ownerScope as keyof typeof RESOURCE_SCOPE
                        ] || RESOURCE_SCOPE.USER
                      }`,
                    })}
                  </TagPill>
                </div>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 280,
              render: (_: unknown, record: any) => {
                const readOnlyRecord = isInheritedResourceScope(
                  record.ownerScope,
                  orgContext,
                );
                if (readOnlyRecord) {
                  return (
                    <span className="faint">
                      {intl.formatMessage({
                        id: 'instances.scope.readOnlyInherited',
                      })}
                    </span>
                  );
                }
                return (
                  <div className="table-actions">
                    <Button
                      size="small"
                      className="table-action-primary"
                      icon={<LinkOutlined />}
                      onClick={() => openBindingModal(record)}
                    >
                      {intl.formatMessage({ id: 'instances.capabilities' })}
                    </Button>
                    {canUpdate ? (
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openEditor(record)}
                      >
                        {intl.formatMessage({ id: 'common.edit' })}
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => removeInstance(record)}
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
      </div>

      <Modal
        open={editorOpen}
        centered
        className="instance-editor-modal"
        title={
          <div className="instance-editor-modal-title">
            <span className="instance-editor-modal-title-icon">
              <RobotOutlined />
            </span>
            <div className="instance-editor-modal-heading">
              <strong>
                {intl.formatMessage({
                  id: editing ? 'instances.editTitle' : 'instances.createTitle',
                })}
              </strong>
              <span>
                {editing?.name ||
                  intl.formatMessage({ id: 'instances.description' })}
              </span>
            </div>
          </div>
        }
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submitEditor()}
        okText={intl.formatMessage({ id: 'common.save' })}
        cancelText={intl.formatMessage({ id: 'common.cancel' })}
        width={960}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" className="instance-editor-form">
          <section className="instance-editor-section instance-editor-basic">
            <div className="instance-editor-section-title">
              <span className="instance-editor-section-mark" />
              <span>
                {intl.formatMessage({ id: 'instances.sectionBasic' })}
              </span>
            </div>
            <div className="instance-editor-basic-grid">
              <Form.Item
                name="name"
                label={intl.formatMessage({ id: 'common.name' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                ]}
              >
                <Input maxLength={64} />
              </Form.Item>
              <Form.Item
                name="businessType"
                label={intl.formatMessage({ id: 'instances.businessType' })}
              >
                <Input maxLength={64} />
              </Form.Item>
              <Form.Item
                name="description"
                label={intl.formatMessage({ id: 'common.description' })}
              >
                <Input maxLength={255} />
              </Form.Item>
            </div>
          </section>
          <div className="instance-editor-columns">
            <div className="instance-editor-column">
              <section className="instance-editor-section">
                <div className="instance-editor-section-title">
                  <span className="instance-editor-section-mark" />
                  <span>
                    {intl.formatMessage({ id: 'instances.sectionRuntime' })}
                  </span>
                </div>
                <div className="form-grid two">
                  <Form.Item
                    name="modelRouteId"
                    label={intl.formatMessage({ id: 'instances.modelRoute' })}
                  >
                    <Select
                      allowClear
                      options={routeOptions}
                      showSearch
                      optionFilterProp="label"
                    />
                  </Form.Item>
                  <Form.Item
                    name="instanceRole"
                    label={intl.formatMessage({ id: 'instances.role' })}
                  >
                    <Select
                      options={INSTANCE_ROLES.map((item) => ({
                        value: item,
                        label: intl.formatMessage({
                          id: `instances.role.${item}`,
                        }),
                      }))}
                    />
                  </Form.Item>
                </div>
                <div className="form-grid three">
                  <Form.Item
                    name="maxLoopCount"
                    label={intl.formatMessage({ id: 'instances.maxLoopCount' })}
                  >
                    <InputNumber min={0} max={2000} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item
                    name="completionProtocol"
                    label={intl.formatMessage({
                      id: 'instances.completionProtocol',
                    })}
                  >
                    <Select
                      options={COMPLETION_PROTOCOL_OPTIONS.map((item) => ({
                        value: item,
                        label: intl.formatMessage({
                          id: `models.protocol.${item}`,
                        }),
                      }))}
                    />
                  </Form.Item>
                  <Form.Item
                    name="activeInputMode"
                    label={intl.formatMessage({ id: 'chat.activeInputMode' })}
                  >
                    <Select
                      options={[
                        {
                          value: '',
                          label: intl.formatMessage({
                            id: 'instances.inherit',
                          }),
                        },
                        {
                          value: ACTIVE_INPUT_MODE.APPEND,
                          label: intl.formatMessage({
                            id: 'chat.activeInputModeAppend',
                          }),
                        },
                        {
                          value: ACTIVE_INPUT_MODE.INTERRUPT,
                          label: intl.formatMessage({
                            id: 'chat.activeInputModeInterrupt',
                          }),
                        },
                      ]}
                    />
                  </Form.Item>
                </div>
              </section>
              <section className="instance-editor-section">
                <div className="instance-editor-section-title">
                  <span className="instance-editor-section-mark" />
                  <span>
                    {intl.formatMessage({ id: 'instances.sectionAdvanced' })}
                  </span>
                </div>
                <div className="instance-editor-switches">
                  <div className="instance-editor-switch-card">
                    <span>
                      {intl.formatMessage({
                        id: 'instances.allowConsoleSession',
                      })}
                    </span>
                    <Form.Item
                      name="allowConsoleSession"
                      valuePropName="checked"
                      noStyle
                    >
                      <Switch />
                    </Form.Item>
                  </div>
                  <div className="instance-editor-switch-card">
                    <span>
                      {intl.formatMessage({
                        id: 'instances.allowWidgetSession',
                      })}
                    </span>
                    <Form.Item
                      name="allowWidgetSession"
                      valuePropName="checked"
                      noStyle
                    >
                      <Switch />
                    </Form.Item>
                  </div>
                </div>
                <Form.Item
                  name="config"
                  label={intl.formatMessage({ id: 'settings.config' })}
                >
                  <Input.TextArea
                    rows={2}
                    maxLength={8000}
                    className="mono-input"
                  />
                </Form.Item>
              </section>
            </div>
            <div className="instance-editor-column">
              <section className="instance-editor-section instance-editor-prompts">
                <div className="instance-editor-section-title">
                  <span className="instance-editor-section-mark" />
                  <span>
                    {intl.formatMessage({ id: 'instances.sectionPrompts' })}
                  </span>
                </div>
                <Form.Item
                  name="systemPrompt"
                  label={intl.formatMessage({ id: 'instances.systemPrompt' })}
                >
                  <Input.TextArea rows={6} maxLength={5000} />
                </Form.Item>
                <Form.Item
                  name="customInstructions"
                  label={intl.formatMessage({
                    id: 'instances.customInstructions',
                  })}
                >
                  <Input.TextArea rows={5} maxLength={5000} />
                </Form.Item>
              </section>
            </div>
          </div>
        </Form>
      </Modal>

      <Modal
        open={Boolean(bindingTarget)}
        centered
        className="instance-binding-modal"
        title={
          <div className="instance-binding-modal-title">
            <span className="instance-binding-modal-title-icon">
              <LinkOutlined />
            </span>
            <div className="instance-binding-modal-heading">
              <strong>
                {bindingTarget?.name ||
                  intl.formatMessage({ id: 'instances.capabilities' })}
              </strong>
              <span>
                {intl.formatMessage({ id: 'instances.capabilities' })}
              </span>
            </div>
          </div>
        }
        onCancel={() => {
          setBindingTarget(null);
          setPendingBindings([]);
          setBoundKeyword('');
          setBindingKeyword('');
        }}
        footer={null}
        width={800}
        destroyOnHidden
      >
        <div className="instance-binding">
          <div className="instance-binding-list-head">
            <span className="instance-binding-list-title">
              {intl.formatMessage({ id: 'instances.boundCapabilities' })}
            </span>
            <span className="instance-binding-count">
              {intl.formatMessage(
                { id: 'instances.capabilityCount' },
                { count: displayedCapabilityCount },
              )}
            </span>
          </div>
          {displayedCapabilityCount ? (
            <div className="instance-binding-bound-toolbar">
              <div
                className="binding-category-tabs instance-binding-tabs"
                role="tablist"
                aria-label={intl.formatMessage({
                  id: 'instances.boundCapabilities',
                })}
              >
                {boundGroups.map((group) => {
                  const active = activeBoundType === group.type;
                  return (
                    <button
                      key={group.type}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`binding-category-tab ${
                        active ? 'active' : ''
                      }`}
                      onClick={() => {
                        setBoundType(group.type);
                        setBoundKeyword('');
                      }}
                    >
                      {bindingTypeIcon(group.type)}
                      <span>
                        {intl.formatMessage({
                          id:
                            BINDING_TYPE_KEYS[group.type] ||
                            'capabilities.bindingType.unknown',
                        })}
                      </span>
                      <span className="instance-binding-tab-count">
                        {group.items.length}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Input
                allowClear
                prefix={<SearchOutlined />}
                className="binding-search-input"
                placeholder={intl.formatMessage({
                  id: 'instances.searchBoundCapabilities',
                })}
                aria-label={intl.formatMessage({
                  id: 'instances.searchBoundCapabilities',
                })}
                value={boundKeyword}
                onChange={(event) => setBoundKeyword(event.target.value)}
              />
            </div>
          ) : null}
          <div className="instance-binding-list">
            {capabilitiesLoading && !displayedCapabilityCount ? (
              <div className="instance-binding-empty">
                <Spin size="small" />
              </div>
            ) : boundQuery.isError && !displayedCapabilityCount ? (
              <div className="instance-binding-empty">
                <ApiOutlined />
                <span>
                  {intl.formatMessage({
                    id: 'instances.boundCapabilitiesLoadFailed',
                  })}
                </span>
              </div>
            ) : boundGroups.length ? (
              activeBoundItems.length ? (
                <div className="instance-binding-sections">
                  {activeAutoBoundItems.length ? (
                    <section className="instance-binding-section instance-binding-auto-section">
                      <div className="instance-binding-section-head">
                        <span className="instance-binding-section-title">
                          <ThunderboltOutlined />
                          <span>
                            {intl.formatMessage({
                              id: 'instances.builtinAutoTitle',
                            })}
                          </span>
                        </span>
                        <span className="instance-binding-auto-hint">
                          {intl.formatMessage({
                            id: 'instances.builtinAutoHint',
                          })}
                        </span>
                        <span className="instance-binding-section-count">
                          {activeAutoBoundItems.length}
                        </span>
                      </div>
                      {activeAutoBoundItems.map(renderBoundItem)}
                    </section>
                  ) : null}
                  {activeManualBoundItems.length ? (
                    <section className="instance-binding-section">
                      {activeBoundType === BUILTIN_BINDING_TYPE &&
                      autoBuiltinRows.length ? (
                        <div className="instance-binding-section-head">
                          <span className="instance-binding-section-title">
                            <span>
                              {intl.formatMessage({
                                id: 'instances.manualBoundTitle',
                              })}
                            </span>
                          </span>
                          <span className="instance-binding-section-count">
                            {activeManualBoundItems.length}
                          </span>
                        </div>
                      ) : null}
                      {activeManualBoundItems.map(renderBoundItem)}
                    </section>
                  ) : null}
                </div>
              ) : (
                <div className="instance-binding-empty">
                  <SearchOutlined />
                  <span>
                    {intl.formatMessage({
                      id: 'instances.noMatchedCapabilities',
                    })}
                  </span>
                </div>
              )
            ) : (
              <div className="instance-binding-empty">
                <ApiOutlined />
                <span>
                  {intl.formatMessage({ id: 'instances.noBoundCapabilities' })}
                </span>
              </div>
            )}
          </div>
          {canBind ? (
            <div className="instance-binding-add">
              <div className="instance-binding-add-head">
                <div className="instance-binding-add-title">
                  <span className="instance-binding-add-icon">
                    <PlusOutlined />
                  </span>
                  <span>
                    {intl.formatMessage({ id: 'instances.addCapability' })}
                  </span>
                </div>
                <Button
                  type="primary"
                  size="small"
                  loading={bindingSubmitting}
                  disabled={!pendingBindings.length || bindingSubmitting}
                  onClick={() => void bindSelected()}
                >
                  {intl.formatMessage(
                    { id: 'instances.bindSelected' },
                    { count: pendingBindings.length },
                  )}
                </Button>
              </div>
              <div className="instance-binding-transfer">
                <div className="binding-pane">
                  <div className="binding-pane-head">
                    <span className="binding-pane-title">
                      {intl.formatMessage({
                        id: 'instances.availableCapabilities',
                      })}
                    </span>
                    <span className="binding-pane-count">
                      {filteredBindingOptions.length}
                    </span>
                  </div>
                  <div
                    className="binding-category-tabs"
                    role="tablist"
                    aria-label={intl.formatMessage({
                      id: 'instances.availableCapabilities',
                    })}
                  >
                    {bindingTypeOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="tab"
                        aria-selected={bindingType === option.value}
                        className={`binding-category-tab ${
                          bindingType === option.value ? 'active' : ''
                        }`}
                        onClick={() => {
                          setBindingType(option.value);
                          setBindingKeyword('');
                        }}
                      >
                        {bindingTypeIcon(option.value)}
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    className="binding-search-input binding-pane-search"
                    placeholder={intl.formatMessage({
                      id: 'instances.searchAvailableCapabilities',
                    })}
                    aria-label={intl.formatMessage({
                      id: 'instances.searchAvailableCapabilities',
                    })}
                    value={bindingKeyword}
                    onChange={(event) => setBindingKeyword(event.target.value)}
                  />
                  <div className="binding-pane-list">
                    {bindingOptionsQuery.isLoading ? (
                      <div className="binding-pane-empty">
                        <Spin size="small" />
                      </div>
                    ) : bindingOptionsQuery.isError ? (
                      <div className="binding-pane-empty">
                        <ApiOutlined />
                        <span>
                          {intl.formatMessage({ id: 'settings.actionFailed' })}
                        </span>
                      </div>
                    ) : filteredBindingOptions.length ? (
                      filteredBindingOptions.map((option: any) => {
                        const optionKey = bindingOptionKey(
                          bindingType,
                          String(option.value),
                        );
                        const alreadyBound = boundKeySet.has(optionKey);
                        const selected = pendingBindings.some(
                          (item) => item.key === optionKey,
                        );
                        return (
                          <button
                            key={optionKey}
                            type="button"
                            disabled={alreadyBound}
                            className={`binding-option ${
                              selected ? 'selected' : ''
                            } ${alreadyBound ? 'is-bound' : ''}`}
                            onClick={() => togglePendingBinding(option)}
                          >
                            <span className="binding-option-check">
                              {selected || alreadyBound ? (
                                <CheckOutlined />
                              ) : null}
                            </span>
                            <span className="binding-option-main">
                              <span className="binding-option-title">
                                <strong title={option.label}>
                                  {option.label}
                                </strong>
                              </span>
                              {option.description ? (
                                <span className="binding-option-desc">
                                  {option.description}
                                </span>
                              ) : null}
                              {option.accessMode || option.securityLevel ? (
                                <span className="binding-option-tags">
                                  {option.accessMode ? (
                                    <TagPill tone="blue">
                                      {intl.formatMessage({
                                        id:
                                          ACCESS_MODE_LABEL_KEYS[
                                            option.accessMode
                                          ] || 'capabilities.accessReadWrite',
                                      })}
                                    </TagPill>
                                  ) : null}
                                  {option.securityLevel ? (
                                    <TagPill tone="amber">
                                      {intl.formatMessage({
                                        id:
                                          SECURITY_LEVEL_LABEL_KEYS[
                                            option.securityLevel
                                          ] || 'capabilities.securityL1',
                                      })}
                                    </TagPill>
                                  ) : null}
                                </span>
                              ) : null}
                            </span>
                            {alreadyBound ? (
                              <span className="binding-option-bound">
                                {intl.formatMessage({
                                  id: 'instances.alreadyBound',
                                })}
                              </span>
                            ) : null}
                          </button>
                        );
                      })
                    ) : (
                      <div className="binding-pane-empty">
                        <ApiOutlined />
                        <span>
                          {intl.formatMessage({
                            id: availableOptions.length
                              ? 'instances.noMatchedCapabilities'
                              : 'instances.noAvailableCapabilities',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="binding-pane">
                  <div className="binding-pane-head">
                    <span className="binding-pane-title">
                      {intl.formatMessage({ id: 'instances.pendingBindings' })}
                    </span>
                    <span className="binding-pane-count">
                      {pendingBindings.length}
                    </span>
                  </div>
                  <div className="binding-pane-list">
                    {pendingBindings.length ? (
                      pendingBindings.map((item) => (
                        <div className="binding-target-item" key={item.key}>
                          <div className="binding-target-main">
                            <strong title={item.label}>{item.label}</strong>
                            <div className="binding-target-meta">
                              <span className="instance-binding-type">
                                {intl.formatMessage({
                                  id:
                                    BINDING_TYPE_KEYS[item.type] ||
                                    'capabilities.bindingType.unknown',
                                })}
                              </span>
                              {item.accessMode ? (
                                <TagPill tone="blue">
                                  {intl.formatMessage({
                                    id:
                                      ACCESS_MODE_LABEL_KEYS[item.accessMode] ||
                                      'capabilities.accessReadWrite',
                                  })}
                                </TagPill>
                              ) : null}
                              {item.securityLevel ? (
                                <TagPill tone="amber">
                                  {intl.formatMessage({
                                    id:
                                      SECURITY_LEVEL_LABEL_KEYS[
                                        item.securityLevel
                                      ] || 'capabilities.securityL1',
                                  })}
                                </TagPill>
                              ) : null}
                            </div>
                            {item.description ? (
                              <span className="binding-target-desc">
                                {item.description}
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            className="binding-target-remove"
                            title={intl.formatMessage({
                              id: 'instances.removePending',
                            })}
                            aria-label={intl.formatMessage({
                              id: 'instances.removePending',
                            })}
                            onClick={() => removePendingBinding(item.key)}
                          >
                            <CloseOutlined />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="binding-pane-empty">
                        <ApiOutlined />
                        <span>
                          {intl.formatMessage({
                            id: 'instances.pendingBindingsEmpty',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
