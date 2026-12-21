import {
  ApiOutlined,
  PlusOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  ToolOutlined,
  WifiOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Spin,
  Switch,
  type TableProps,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import {
  ACCESS_MODE,
  ACCESS_MODE_LABEL_KEYS,
  ACCESS_MODE_OPTIONS,
  APPROVAL_SCOPE,
  APPROVAL_SCOPE_LABEL_KEYS,
  APPROVAL_SCOPE_OPTIONS,
  CAPABILITY_LABEL_KEYS,
  CAPABILITY_STATUS,
  CAPABILITY_TYPE,
  CAPABILITY_TYPES,
  type CapabilityType,
  COMMON_STATUS,
  MCP_SERVER_TYPE,
  MCP_SERVER_TYPE_OPTIONS,
  RESOURCE_SCOPE,
  SECURITY_LEVEL,
  SECURITY_LEVEL_LABEL_KEYS,
  SECURITY_LEVEL_OPTIONS,
} from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';

const MCP_DEFAULT_AUTH_CONFIG = '';
const SKILL_DEFINITION_VERSION = 1;

const PERMISSION_BY_TYPE: Record<
  CapabilityType,
  { create: string; update: string; remove: string }
> = {
  [CAPABILITY_TYPE.MCP]: {
    create: PERMISSIONS.CAPABILITY_MCP_CREATE,
    update: PERMISSIONS.CAPABILITY_MCP_UPDATE,
    remove: PERMISSIONS.CAPABILITY_MCP_DELETE,
  },
  [CAPABILITY_TYPE.SKILL]: {
    create: PERMISSIONS.CAPABILITY_SKILL_CREATE,
    update: PERMISSIONS.CAPABILITY_SKILL_UPDATE,
    remove: PERMISSIONS.CAPABILITY_SKILL_DELETE,
  },
  [CAPABILITY_TYPE.CLI]: {
    create: PERMISSIONS.CAPABILITY_CLI_CREATE,
    update: PERMISSIONS.CAPABILITY_CLI_UPDATE,
    remove: PERMISSIONS.CAPABILITY_CLI_DELETE,
  },
  [CAPABILITY_TYPE.BUILTIN]: {
    create: '',
    update: '',
    remove: '',
  },
};

function statusTone(status?: string): TagTone {
  return status === CAPABILITY_STATUS.ENABLED || status === COMMON_STATUS.ACTIVE
    ? 'green'
    : 'default';
}

function formatToolSchema(raw?: string): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function parseSkillDefinition(raw?: string): {
  promptTemplate: string;
  parameters: string;
} {
  if (!raw) return { promptTemplate: '', parameters: '' };
  try {
    const parsed = JSON.parse(raw);
    return {
      promptTemplate:
        typeof parsed?.promptTemplate === 'string' ? parsed.promptTemplate : '',
      parameters:
        parsed?.parameters === undefined || parsed?.parameters === null
          ? ''
          : JSON.stringify(parsed.parameters, null, 2),
    };
  } catch {
    return { promptTemplate: raw, parameters: '' };
  }
}

export function CapabilitiesSettings() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [category, setCategory] = useState<CapabilityType>(CAPABILITY_TYPE.MCP);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [editorType, setEditorType] = useState<CapabilityType>(
    CAPABILITY_TYPE.MCP,
  );
  const [testingMcpId, setTestingMcpId] = useState<number | null>(null);
  const [toolsTarget, setToolsTarget] = useState<any>(null);
  const [callTool, setCallTool] = useState<any>(null);
  const [toolArgs, setToolArgs] = useState('{}');
  const [toolResult, setToolResult] = useState('');
  const [toolCallError, setToolCallError] = useState('');
  const [callingTool, setCallingTool] = useState(false);
  const [publishRecord, setPublishRecord] = useState<any>(null);
  const [publishScope, setPublishScope] = useState<string>('');
  const orgContext = useCurrentOrgContext();
  const publishTargetOptions = useMemo(() => {
    if (orgContext.isPlatform) return [RESOURCE_SCOPE.PLATFORM];
    if (orgContext.isEnterprise) return [RESOURCE_SCOPE.ENTERPRISE];
    if (orgContext.isOrganization) return [RESOURCE_SCOPE.ORGANIZATION];
    return [];
  }, [
    orgContext.isEnterprise,
    orgContext.isOrganization,
    orgContext.isPlatform,
  ]);
  const [form] = Form.useForm();

  const isBuiltin = category === CAPABILITY_TYPE.BUILTIN;
  const listQuery = useQuery({
    queryKey: settingsQueryKeys.capabilities(tenantId, category, page, keyword),
    queryFn: () => {
      const params = {
        page,
        size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
        keyword: keyword || undefined,
      };
      if (category === CAPABILITY_TYPE.MCP)
        return capabilityApi.mcpPage(params);
      if (category === CAPABILITY_TYPE.SKILL)
        return capabilityApi.skillPage(params);
      if (category === CAPABILITY_TYPE.CLI)
        return capabilityApi.cliPage(params);
      return Promise.resolve({ records: [], total: 0 });
    },
    enabled: !isBuiltin,
  });
  const builtinQuery = useQuery({
    queryKey: settingsQueryKeys.builtin(tenantId, page),
    queryFn: () =>
      capabilityApi.builtinPage({
        page,
        size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
      }),
    enabled: isBuiltin,
  });
  const toolsQuery = useQuery({
    queryKey: settingsQueryKeys.mcpTools(tenantId, toolsTarget?.id),
    queryFn: () => capabilityApi.mcpTools(toolsTarget.id),
    enabled: Boolean(toolsTarget?.id),
  });
  const mcpTools = toolsQuery.data || [];

  const rows = isBuiltin
    ? builtinQuery.data?.records || []
    : listQuery.data?.records || [];
  const loading = isBuiltin ? builtinQuery.isLoading : listQuery.isLoading;
  const total = isBuiltin
    ? builtinQuery.data?.total || 0
    : listQuery.data?.total || 0;
  const typePermissions = PERMISSION_BY_TYPE[category];
  const canCreate =
    Boolean(typePermissions.create) &&
    hasPermission(permissions, typePermissions.create as any);
  const canUpdate =
    Boolean(typePermissions.update) &&
    hasPermission(permissions, typePermissions.update as any);
  const canDelete =
    Boolean(typePermissions.remove) &&
    hasPermission(permissions, typePermissions.remove as any);
  const canTestMcp = hasPermission(
    permissions,
    PERMISSIONS.CAPABILITY_MCP_TEST,
  );
  const canPublishMcp = hasPermission(
    permissions,
    PERMISSIONS.CAPABILITY_MCP_UPDATE,
  );
  const canPublishSkill = hasPermission(
    permissions,
    PERMISSIONS.CAPABILITY_SKILL_PUBLISH,
  );

  const openPublishModal = (record: any) => {
    setPublishRecord(record);
    setPublishScope(publishTargetOptions[0] || '');
  };

  const submitPublish = async () => {
    if (!publishRecord || !publishScope) return;
    try {
      if (category === CAPABILITY_TYPE.MCP) {
        await capabilityApi.mcpPublish(publishRecord.id, publishScope);
      } else {
        await capabilityApi.skillPublish(publishRecord.id, publishScope);
      }
      message.success(
        intl.formatMessage({ id: 'capabilities.publishSuccess' }),
      );
      setPublishRecord(null);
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

  const withdrawShared = (record: any) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'capabilities.withdraw' }),
      content: intl.formatMessage(
        { id: 'capabilities.withdrawConfirm' },
        { name: record.name },
      ),
      okButtonProps: { danger: true },
      onOk: () =>
        runAction(
          () =>
            category === CAPABILITY_TYPE.MCP
              ? capabilityApi.mcpWithdraw(record.id)
              : capabilityApi.skillWithdraw(record.id),
          'capabilities.withdrawSuccess',
        ),
    });
  };

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.capabilitiesPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.hubPrefix(tenantId),
    });
  };

  const openEditor = (type: CapabilityType, record?: any) => {
    setEditorType(type);
    setEditing(record || null);
    setEditorOpen(true);
  };

  useEffect(() => {
    if (!editorOpen) return;
    form.resetFields();
    const record = editing;
    if (editorType === CAPABILITY_TYPE.MCP) {
      form.setFieldsValue(
        record
          ? {
              name: record.name,
              description: record.description,
              serverUrl: record.serverUrl,
              serverType: record.serverType || MCP_SERVER_TYPE.HTTP,
              authConfig: record.authConfig || MCP_DEFAULT_AUTH_CONFIG,
              capabilityKey: record.capabilityKey,
              compressEnabled: Boolean(record.compressEnabled),
              accessMode: record.accessMode || ACCESS_MODE.READ_WRITE,
              securityLevel: record.securityLevel || SECURITY_LEVEL.L1,
              approvalScope: record.approvalScope || APPROVAL_SCOPE.ONCE,
            }
          : {
              serverType: MCP_SERVER_TYPE.HTTP,
              compressEnabled: false,
              accessMode: ACCESS_MODE.READ_WRITE,
              securityLevel: SECURITY_LEVEL.L1,
              approvalScope: APPROVAL_SCOPE.ONCE,
            },
      );
    } else if (editorType === CAPABILITY_TYPE.SKILL) {
      const definition = parseSkillDefinition(record?.definition);
      form.setFieldsValue(
        record
          ? {
              name: record.name,
              description: record.description,
              promptTemplate: definition.promptTemplate,
              parameters: definition.parameters,
            }
          : {},
      );
    } else {
      form.setFieldsValue(
        record
          ? {
              name: record.name,
              commandTemplate: record.commandTemplate,
              workingDir: record.workingDir,
              paramSchema: record.paramSchema,
              compressEnabled: Boolean(record.compressEnabled),
              accessMode: record.accessMode || ACCESS_MODE.READ_WRITE,
              securityLevel: record.securityLevel || SECURITY_LEVEL.L1,
              approvalScope: record.approvalScope || APPROVAL_SCOPE.ONCE,
            }
          : {
              compressEnabled: false,
              accessMode: ACCESS_MODE.READ_WRITE,
              securityLevel: SECURITY_LEVEL.L1,
              approvalScope: APPROVAL_SCOPE.ONCE,
            },
      );
    }
  }, [editorOpen, editorType, editing, form]);

  const submitEditor = async () => {
    try {
      const values = await form.validateFields();
      if (editorType === CAPABILITY_TYPE.MCP) {
        const payload = {
          name: values.name,
          description: values.description || undefined,
          serverUrl: values.serverUrl,
          serverType: values.serverType,
          authConfig: values.authConfig || undefined,
          capabilityKey: values.capabilityKey || undefined,
          compressEnabled: Boolean(values.compressEnabled),
          accessMode: values.accessMode,
          securityLevel: values.securityLevel,
          approvalScope: values.approvalScope,
        };
        if (editing) await capabilityApi.mcpUpdate(editing.id, payload);
        else await capabilityApi.mcpCreate(payload);
      } else if (editorType === CAPABILITY_TYPE.SKILL) {
        let parameters: unknown;
        if (values.parameters?.trim()) {
          try {
            parameters = JSON.parse(values.parameters);
          } catch {
            message.error(
              intl.formatMessage({ id: 'capabilities.invalidJson' }),
            );
            return;
          }
        }
        const definition = JSON.stringify({
          version: SKILL_DEFINITION_VERSION,
          parameters,
          promptTemplate: values.promptTemplate,
        });
        const payload = {
          name: values.name,
          description: values.description || undefined,
          definition,
        };
        if (editing) await capabilityApi.skillUpdate(editing.id, payload);
        else await capabilityApi.skillCreate(payload);
      } else {
        const payload = {
          name: values.name,
          commandTemplate: values.commandTemplate,
          workingDir: values.workingDir,
          paramSchema: values.paramSchema || undefined,
          compressEnabled: Boolean(values.compressEnabled),
          accessMode: values.accessMode,
          securityLevel: values.securityLevel,
          approvalScope: values.approvalScope,
        };
        if (editing) await capabilityApi.cliUpdate(editing.id, payload);
        else await capabilityApi.cliCreate(payload);
      }
      message.success(intl.formatMessage({ id: 'settings.saved' }));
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

  const removeItem = (record: any) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'settings.deleteCapabilityTitle' }),
      content: intl.formatMessage(
        { id: 'settings.deleteCapabilityDesc' },
        {
          name:
            record.name ||
            record.displayNameEn ||
            record.displayNameCn ||
            `#${record.id}`,
        },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          if (category === CAPABILITY_TYPE.MCP)
            await capabilityApi.mcpDelete(record.id);
          else if (category === CAPABILITY_TYPE.SKILL)
            await capabilityApi.skillDelete(record.id);
          else await capabilityApi.cliDelete(record.id);
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          invalidate();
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

  const runAction = async (
    action: () => Promise<unknown>,
    successKey: string,
  ) => {
    try {
      await action();
      message.success(intl.formatMessage({ id: successKey }));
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

  const testMcpConnection = async (record: any) => {
    if (testingMcpId != null) return;
    const id = Number(record.id);
    setTestingMcpId(id);
    try {
      const result = await capabilityApi.mcpTest(id);
      if (result?.ok) {
        message.success(
          intl.formatMessage(
            { id: 'capabilities.testSuccessWithTools' },
            { count: Number(result?.toolCount || 0) },
          ),
        );
      } else {
        message.error(
          result?.message ||
            intl.formatMessage({ id: 'capabilities.testFailed' }),
        );
      }
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'capabilities.testFailed' }),
        ),
      );
    } finally {
      setTestingMcpId(null);
    }
  };

  const openTools = (record: any) => {
    setToolsTarget(record);
    setCallTool(null);
    setToolArgs('{}');
    setToolResult('');
    setToolCallError('');
  };

  const closeTools = () => {
    setToolsTarget(null);
    setCallTool(null);
    setToolArgs('{}');
    setToolResult('');
    setToolCallError('');
  };

  const closeToolCall = () => {
    setCallTool(null);
    setToolArgs('{}');
    setToolResult('');
    setToolCallError('');
  };

  const openToolCall = (tool: any) => {
    setCallTool(tool);
    setToolArgs('{}');
    setToolResult('');
    setToolCallError('');
  };

  const callSelectedTool = async () => {
    if (!toolsTarget || !callTool?.name || callingTool) return;
    let parsedArgs: Record<string, unknown>;
    try {
      parsedArgs = toolArgs.trim() ? JSON.parse(toolArgs) : {};
    } catch {
      const invalid = intl.formatMessage({ id: 'capabilities.argsInvalid' });
      setToolCallError(invalid);
      message.error(invalid);
      return;
    }
    setCallingTool(true);
    setToolCallError('');
    setToolResult('');
    try {
      const result = await capabilityApi.mcpCallTool(
        toolsTarget.id,
        callTool.name,
        parsedArgs,
      );
      setToolResult(
        typeof result === 'string' ? result : JSON.stringify(result, null, 2),
      );
    } catch (error) {
      setToolCallError(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'capabilities.callFailed' }),
        ),
      );
    } finally {
      setCallingTool(false);
    }
  };

  const columns: TableProps<any>['columns'] = useMemo(() => {
    if (isBuiltin) {
      return [
        {
          title: intl.formatMessage({ id: 'common.name' }),
          dataIndex: 'name',
          render: (_: string, record: any) => {
            const primaryName =
              intl.locale === 'en-US'
                ? record.displayNameEn || record.name
                : record.displayNameCn || record.name;
            return (
              <div className="capability-name-cell">
                <strong title={primaryName}>{primaryName}</strong>
                {record.description ? (
                  <span
                    className="capability-name-sub"
                    title={record.description}
                  >
                    {record.description}
                  </span>
                ) : null}
              </div>
            );
          },
        },
        {
          title: intl.formatMessage({ id: 'capabilities.accessMode' }),
          dataIndex: 'accessMode',
          width: 96,
          render: (value: string) => (
            <TagPill tone="blue">
              {intl.formatMessage({
                id:
                  ACCESS_MODE_LABEL_KEYS[value] ||
                  'capabilities.accessReadWrite',
              })}
            </TagPill>
          ),
        },
        {
          title: intl.formatMessage({ id: 'capabilities.securityLevel' }),
          dataIndex: 'securityLevel',
          width: 136,
          render: (value: string) => (
            <TagPill tone={value === SECURITY_LEVEL.L2 ? 'amber' : 'default'}>
              {intl.formatMessage({
                id:
                  SECURITY_LEVEL_LABEL_KEYS[value] || 'capabilities.securityL1',
              })}
            </TagPill>
          ),
        },
        {
          title: intl.formatMessage({ id: 'capabilities.approvalScope' }),
          dataIndex: 'approvalScope',
          width: 136,
          render: (value: string) => (
            <TagPill>
              {intl.formatMessage({
                id:
                  APPROVAL_SCOPE_LABEL_KEYS[value] ||
                  'capabilities.approvalOnce',
              })}
            </TagPill>
          ),
        },
      ];
    }
    return [
      {
        title: intl.formatMessage({ id: 'common.name' }),
        dataIndex: 'name',
        render: (value: string, record: any) => {
          const hasDescription = Boolean(record.description);
          const secondary = hasDescription
            ? record.description
            : record.serverUrl || record.commandTemplate || '';
          const secondaryIsCode =
            !hasDescription &&
            Boolean(record.serverUrl || record.commandTemplate);
          return (
            <div className="capability-name-cell">
              <strong title={value}>{value}</strong>
              {secondary ? (
                <span
                  className={`capability-name-sub ${
                    secondaryIsCode ? 'is-code' : ''
                  }`}
                  title={secondary}
                >
                  {secondary}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        title: intl.formatMessage({ id: 'common.status' }),
        dataIndex: 'status',
        width: 148,
        render: (value: string, record: any) => (
          <div className="inline-actions capability-status-cell">
            <TagPill tone={statusTone(value)}>
              {intl.formatMessage({ id: `status.value.${value || 'UNKNOWN'}` })}
            </TagPill>
            {category === CAPABILITY_TYPE.MCP && record.hubMcpId ? (
              <TagPill tone={record.hasUnpublished ? 'amber' : 'blue'}>
                {intl.formatMessage(
                  {
                    id: record.hasUnpublished
                      ? 'capabilities.hubOutdated'
                      : 'capabilities.hubPublished',
                  },
                  { version: record.hubVersion ?? '-' },
                )}
              </TagPill>
            ) : null}
            {category === CAPABILITY_TYPE.SKILL && record.hubSkillId ? (
              <TagPill tone={record.hasUnpublished ? 'amber' : 'blue'}>
                {intl.formatMessage(
                  {
                    id: record.hasUnpublished
                      ? 'capabilities.hubOutdated'
                      : 'capabilities.hubPublished',
                  },
                  { version: record.hubVersion ?? '-' },
                )}
              </TagPill>
            ) : null}
            {category === CAPABILITY_TYPE.SKILL && record.originSkillId ? (
              <TagPill tone="purple">
                {intl.formatMessage({ id: 'capabilities.installedFromHub' })}
              </TagPill>
            ) : null}
          </div>
        ),
      },
      ...(category === CAPABILITY_TYPE.MCP || category === CAPABILITY_TYPE.CLI
        ? [
            {
              title: intl.formatMessage({ id: 'capabilities.accessMode' }),
              dataIndex: 'accessMode',
              width: 96,
              render: (value: string) => (
                <TagPill tone="blue">
                  {intl.formatMessage({
                    id:
                      ACCESS_MODE_LABEL_KEYS[value] ||
                      'capabilities.accessReadWrite',
                  })}
                </TagPill>
              ),
            },
          ]
        : []),
      {
        title: intl.formatMessage({ id: 'common.actions' }),
        width: 300,
        render: (_: unknown, record: any) => (
          <div className="table-actions">
            {category === CAPABILITY_TYPE.MCP && canTestMcp ? (
              <>
                <Button
                  size="small"
                  icon={<WifiOutlined />}
                  loading={testingMcpId === Number(record.id)}
                  disabled={
                    testingMcpId != null && testingMcpId !== Number(record.id)
                  }
                  onClick={() => void testMcpConnection(record)}
                >
                  {intl.formatMessage({ id: 'common.test' })}
                </Button>
                <Button
                  size="small"
                  icon={<ToolOutlined />}
                  onClick={() => openTools(record)}
                >
                  {intl.formatMessage({ id: 'capabilities.tools' })}
                </Button>
              </>
            ) : null}
            {category === CAPABILITY_TYPE.SKILL && canUpdate ? (
              <Button
                size="small"
                onClick={() =>
                  void runAction(
                    () =>
                      capabilityApi.skillUpdateStatus(
                        record.id,
                        record.status === CAPABILITY_STATUS.ENABLED
                          ? CAPABILITY_STATUS.DISABLED
                          : CAPABILITY_STATUS.ENABLED,
                      ),
                    'capabilities.statusUpdated',
                  )
                }
              >
                {intl.formatMessage({
                  id:
                    record.status === CAPABILITY_STATUS.ENABLED
                      ? 'capabilities.disable'
                      : 'capabilities.enable',
                })}
              </Button>
            ) : null}
            {category === CAPABILITY_TYPE.MCP && canPublishMcp ? (
              <Button size="small" onClick={() => openPublishModal(record)}>
                {intl.formatMessage({
                  id: record.hubMcpId
                    ? 'capabilities.republish'
                    : 'common.publish',
                })}
              </Button>
            ) : null}
            {category === CAPABILITY_TYPE.SKILL && canPublishSkill ? (
              <Button size="small" onClick={() => openPublishModal(record)}>
                {intl.formatMessage({
                  id: record.hubSkillId
                    ? 'capabilities.republish'
                    : 'common.publish',
                })}
              </Button>
            ) : null}
            {(category === CAPABILITY_TYPE.MCP &&
              record.hubMcpId &&
              canPublishMcp) ||
            (category === CAPABILITY_TYPE.SKILL &&
              record.hubSkillId &&
              canPublishSkill) ? (
              <Button
                size="small"
                danger
                onClick={() => withdrawShared(record)}
              >
                {intl.formatMessage({ id: 'capabilities.withdraw' })}
              </Button>
            ) : null}
            {canUpdate ? (
              <Button size="small" onClick={() => openEditor(category, record)}>
                {intl.formatMessage({ id: 'common.edit' })}
              </Button>
            ) : null}
            {canDelete ? (
              <Button size="small" danger onClick={() => removeItem(record)}>
                {intl.formatMessage({ id: 'common.delete' })}
              </Button>
            ) : null}
          </div>
        ),
      },
    ];
  }, [
    category,
    canDelete,
    canPublishMcp,
    canPublishSkill,
    canTestMcp,
    canUpdate,
    intl,
    isBuiltin,
    testingMcpId,
  ]);

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.capabilities' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.capabilitiesDesc' })}</p>
        <div className="section-title">
          <div className="pill-tabs">
            {CAPABILITY_TYPES.map((item) => (
              <button
                key={item}
                type="button"
                className={category === item ? 'active' : ''}
                onClick={() => {
                  setCategory(item);
                  setPage(PAGINATION.DEFAULT_PAGE);
                  setKeyword('');
                }}
              >
                {intl.formatMessage({ id: CAPABILITY_LABEL_KEYS[item] })}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            {!isBuiltin ? (
              <Input.Search
                size="small"
                allowClear
                style={{ width: 180 }}
                placeholder={intl.formatMessage({ id: 'common.search' })}
                onSearch={(value) => {
                  setKeyword(value.trim());
                  setPage(PAGINATION.DEFAULT_PAGE);
                }}
              />
            ) : null}
            {canCreate && !isBuiltin ? (
              <Button
                size="small"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openEditor(category)}
              >
                {intl.formatMessage({ id: 'common.create' })}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {isBuiltin ? (
        <div className="hint-banner">
          {intl.formatMessage({ id: 'capabilities.builtinReadOnly' })}
        </div>
      ) : null}
      <DataTable
        className="capability-table"
        tableLayout="fixed"
        rowKey={(record: any) => String(record.id ?? record.name)}
        loading={loading}
        dataSource={rows}
        columns={columns}
        locale={{
          emptyText: intl.formatMessage({
            id: `capabilities.${category.toLowerCase()}Empty`,
            defaultMessage: '',
          }),
        }}
      />
      <BackendPagination
        page={page}
        pageSize={PAGINATION.SETTINGS_LIST_PAGE_SIZE}
        total={total}
        onChange={(next) => setPage(next)}
      />

      <Modal
        open={editorOpen}
        title={intl.formatMessage({
          id: editing ? 'settings.editCapability' : 'settings.createCapability',
        })}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submitEditor()}
        width={640}
        destroyOnHidden
      >
        <div className="hint-banner">
          {intl.formatMessage(
            { id: 'settings.capabilityEditorType' },
            {
              type: intl.formatMessage({
                id: CAPABILITY_LABEL_KEYS[editorType],
              }),
            },
          )}
        </div>
        <Form form={form} layout="vertical">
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
            name="description"
            label={intl.formatMessage({ id: 'common.description' })}
          >
            <Input.TextArea rows={2} maxLength={255} />
          </Form.Item>
          {editorType === CAPABILITY_TYPE.MCP ? (
            <>
              <div className="form-grid two">
                <Form.Item
                  name="serverUrl"
                  label={intl.formatMessage({ id: 'capabilities.serverUrl' })}
                  rules={[
                    {
                      required: true,
                      message: intl.formatMessage({
                        id: 'settings.fieldRequired',
                      }),
                    },
                    {
                      type: 'url',
                      message: intl.formatMessage({
                        id: 'capabilities.urlInvalid',
                      }),
                    },
                  ]}
                >
                  <Input placeholder="https://mcp.example.com/sse" />
                </Form.Item>
                <Form.Item
                  name="serverType"
                  label={intl.formatMessage({ id: 'capabilities.serverType' })}
                >
                  <Select
                    options={MCP_SERVER_TYPE_OPTIONS.map((item) => ({
                      value: item,
                      label: item,
                    }))}
                  />
                </Form.Item>
              </div>
              <Form.Item
                name="capabilityKey"
                label={intl.formatMessage({ id: 'capabilities.capabilityKey' })}
              >
                <Input maxLength={64} />
              </Form.Item>
              <Form.Item
                name="authConfig"
                label={intl.formatMessage({ id: 'capabilities.authConfig' })}
              >
                <Input.TextArea rows={2} maxLength={5000} />
              </Form.Item>
            </>
          ) : null}
          {editorType === CAPABILITY_TYPE.SKILL ? (
            <>
              <Form.Item
                name="promptTemplate"
                label={intl.formatMessage({
                  id: 'capabilities.promptTemplate',
                })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                ]}
              >
                <Input.TextArea rows={8} maxLength={100000} />
              </Form.Item>
              <Form.Item
                name="parameters"
                label={intl.formatMessage({ id: 'capabilities.parameters' })}
              >
                <Input.TextArea rows={3} className="mono-input" />
              </Form.Item>
            </>
          ) : null}
          {editorType === CAPABILITY_TYPE.CLI ? (
            <>
              <Form.Item
                name="commandTemplate"
                label={intl.formatMessage({
                  id: 'capabilities.commandTemplate',
                })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                ]}
              >
                <Input maxLength={500} className="mono-input" />
              </Form.Item>
              <Form.Item
                name="workingDir"
                label={intl.formatMessage({ id: 'capabilities.workingDir' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                ]}
              >
                <Input maxLength={500} />
              </Form.Item>
              <Form.Item
                name="paramSchema"
                label={intl.formatMessage({ id: 'capabilities.paramSchema' })}
              >
                <Input.TextArea rows={3} className="mono-input" />
              </Form.Item>
            </>
          ) : null}
          {editorType !== CAPABILITY_TYPE.SKILL ? (
            <>
              <div className="form-grid three">
                <Form.Item
                  name="accessMode"
                  label={intl.formatMessage({ id: 'capabilities.accessMode' })}
                >
                  <Select
                    options={ACCESS_MODE_OPTIONS.map((item) => ({
                      value: item,
                      label: intl.formatMessage({
                        id: ACCESS_MODE_LABEL_KEYS[item],
                      }),
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="securityLevel"
                  label={intl.formatMessage({
                    id: 'capabilities.securityLevel',
                  })}
                >
                  <Select
                    options={SECURITY_LEVEL_OPTIONS.map((item) => ({
                      value: item,
                      label: intl.formatMessage({
                        id: SECURITY_LEVEL_LABEL_KEYS[item],
                      }),
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="approvalScope"
                  label={intl.formatMessage({
                    id: 'capabilities.approvalScope',
                  })}
                >
                  <Select
                    options={APPROVAL_SCOPE_OPTIONS.map((item) => ({
                      value: item,
                      label: intl.formatMessage({
                        id: APPROVAL_SCOPE_LABEL_KEYS[item],
                      }),
                    }))}
                  />
                </Form.Item>
              </div>
              <Form.Item
                name="compressEnabled"
                label={intl.formatMessage({
                  id: 'capabilities.compressEnabled',
                })}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </>
          ) : null}
        </Form>
      </Modal>

      <Modal
        open={Boolean(toolsTarget)}
        title={`${toolsTarget?.name || ''} · ${intl.formatMessage({ id: 'capabilities.tools' })}`}
        onCancel={closeTools}
        footer={null}
        width={720}
        destroyOnHidden
        className="mcp-tools-modal"
      >
        <div className="mcp-tools-bar">
          <div className="mcp-tools-heading">
            <span className="mcp-tools-heading-icon">
              <ToolOutlined />
            </span>
            <div className="mcp-tools-heading-copy">
              <strong>
                {intl.formatMessage({ id: 'capabilities.mcpTools' })}
              </strong>
              <span>
                {intl.formatMessage(
                  { id: 'capabilities.toolsCount' },
                  { count: mcpTools.length },
                )}
              </span>
            </div>
          </div>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={toolsQuery.isFetching}
            onClick={() => void toolsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'capabilities.toolsRefresh' })}
          </Button>
        </div>
        {toolsQuery.isLoading ? (
          <div className="mcp-tools-state">
            <Spin />
            <span>
              {intl.formatMessage({ id: 'capabilities.toolsLoading' })}
            </span>
          </div>
        ) : toolsQuery.isError ? (
          <Alert
            type="error"
            showIcon
            message={intl.formatMessage({
              id: 'capabilities.toolsError',
            })}
            description={toErrorMessage(toolsQuery.error, '')}
            action={
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => void toolsQuery.refetch()}
              >
                {intl.formatMessage({ id: 'common.retry' })}
              </Button>
            }
          />
        ) : mcpTools.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={intl.formatMessage({ id: 'common.empty' })}
          />
        ) : (
          <div className="mcp-tool-list">
            {mcpTools.map((tool: any) => {
              const schema = formatToolSchema(tool?.inputSchema);
              const hasSchema = Boolean(schema && schema.trim() !== '{}');
              return (
                <article className="mcp-tool-card" key={tool?.name}>
                  <div className="mcp-tool-head">
                    <div className="mcp-tool-name">
                      <span className="mcp-tool-icon">
                        <ApiOutlined />
                      </span>
                      <strong>{tool?.name}</strong>
                    </div>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<ThunderboltOutlined />}
                      onClick={() => openToolCall(tool)}
                    >
                      {intl.formatMessage({ id: 'capabilities.tryCall' })}
                    </Button>
                  </div>
                  {tool?.description ? (
                    <p className="mcp-tool-desc">{tool.description}</p>
                  ) : null}
                  {hasSchema ? (
                    <details className="mcp-tool-schema">
                      <summary>
                        {intl.formatMessage({
                          id: 'capabilities.toolSchema',
                        })}
                      </summary>
                      <pre>{schema}</pre>
                    </details>
                  ) : (
                    <div className="mcp-tool-no-schema">
                      {intl.formatMessage({
                        id: 'capabilities.toolNoSchema',
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(callTool)}
        title={intl.formatMessage(
          { id: 'capabilities.tryCallTitle' },
          { tool: callTool?.name || '' },
        )}
        onCancel={closeToolCall}
        onOk={() => void callSelectedTool()}
        okText={intl.formatMessage({ id: 'capabilities.call' })}
        cancelText={intl.formatMessage({ id: 'common.close' })}
        confirmLoading={callingTool}
        width={620}
        destroyOnHidden
        className="mcp-tool-call-modal"
      >
        <div className="mcp-call-tool">
          <span className="mcp-tool-icon">
            <ThunderboltOutlined />
          </span>
          <div className="mcp-call-tool-copy">
            <strong>{callTool?.name}</strong>
            {callTool?.description ? <p>{callTool.description}</p> : null}
          </div>
        </div>
        {formatToolSchema(callTool?.inputSchema) &&
        formatToolSchema(callTool?.inputSchema).trim() !== '{}' ? (
          <details className="mcp-tool-schema mcp-call-schema">
            <summary>
              {intl.formatMessage({ id: 'capabilities.toolSchema' })}
            </summary>
            <pre>{formatToolSchema(callTool?.inputSchema)}</pre>
          </details>
        ) : null}
        <div className="mcp-call-label">
          {intl.formatMessage({ id: 'capabilities.args' })}
        </div>
        <Input.TextArea
          rows={6}
          className="mono-input mcp-call-args"
          spellCheck={false}
          value={toolArgs}
          onChange={(event) => setToolArgs(event.target.value)}
        />
        {toolCallError ? (
          <Alert
            className="mcp-call-alert"
            type="error"
            showIcon
            message={toolCallError}
          />
        ) : null}
        {toolResult ? (
          <>
            <div className="mcp-call-label">
              {intl.formatMessage({ id: 'capabilities.result' })}
            </div>
            <pre className="code-output mcp-call-result">{toolResult}</pre>
          </>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(publishRecord)}
        title={intl.formatMessage({ id: 'hub.publishScope' })}
        onCancel={() => setPublishRecord(null)}
        onOk={() => void submitPublish()}
        okText={intl.formatMessage({
          id:
            publishRecord?.hubMcpId || publishRecord?.hubSkillId
              ? 'capabilities.republish'
              : 'common.publish',
        })}
        cancelText={intl.formatMessage({ id: 'common.cancel' })}
        okButtonProps={{ disabled: !publishScope }}
        destroyOnHidden
      >
        <p className="faint">{publishRecord?.name}</p>
        <Select
          style={{ width: '100%' }}
          value={publishScope || undefined}
          onChange={setPublishScope}
          options={publishTargetOptions.map((item) => ({
            value: item,
            label: intl.formatMessage({ id: `hub.scope.${item}` }),
          }))}
        />
      </Modal>
    </>
  );
}
