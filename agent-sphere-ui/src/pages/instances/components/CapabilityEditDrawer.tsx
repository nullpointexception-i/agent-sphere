import { PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  App,
  Button,
  Drawer,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { agentApi } from '@/services/agentSphere/api';
import CapabilityPicker from './CapabilityPicker';

interface Props {
  record: any;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const ROUTER_ONLY_BUILTIN_IDS = new Set([17, 18, 19, 20, 21, 22]);
const ROUTER_ALLOWED_BUILTIN_IDS = new Set([
  17, 18, 19, 20, 21, 22, 12, 7, 13, 14, 6, 9,
]);

/** Keep in sync with ContextPreparer's ROUTER_ALLOWED_IDS / ROUTER_TOOL_IDS. */
function builtinAllowedForRole(toolId: number, role?: string) {
  if (role === 'ROUTER') return ROUTER_ALLOWED_BUILTIN_IDS.has(toolId);
  return !ROUTER_ONLY_BUILTIN_IDS.has(toolId);
}

export default function CapabilityEditDrawer({
  record,
  open,
  onClose,
  onSaved,
}: Props) {
  const { message } = App.useApp();
  const intl = useIntl();
  const locale = intl.locale;
  const builtinDisplay = (tool: any) =>
    locale === 'en-US'
      ? tool?.displayNameEn || tool?.name || ''
      : tool?.displayNameCn || tool?.name || '';
  const [boundCaps, setBoundCaps] = useState<any[]>([]);
  const [addCaps, setAddCaps] = useState<any[]>([]);
  const [addingType, setAddingType] = useState<string | null>(null);
  const [allBuiltin, setAllBuiltin] = useState<any[]>([]);
  const [toRemoveIds, setToRemoveIds] = useState<Set<number>>(new Set());
  const [localRuntimes, setLocalRuntimes] = useState<any[]>([]);
  const [localRuntimeId, setLocalRuntimeId] = useState<number | undefined>();
  const [localTools, setLocalTools] = useState<any[]>([]);
  const [localToolsLoading, setLocalToolsLoading] = useState(false);
  const recordId = record?.id;

  useEffect(() => {
    if (!open || !recordId) return;
    setAddCaps([]);
    setToRemoveIds(new Set());
    setAddingType(null);
    agentApi.instanceCapabilities
      .listFull(recordId)
      .then(setBoundCaps)
      .catch(() => setBoundCaps([]));
    agentApi.builtin
      .list()
      .then(setAllBuiltin)
      .catch(() => setAllBuiltin([]));
  }, [open, recordId]);

  useEffect(() => {
    if (addingType !== 'local_tool') return;
    agentApi.localRuntimes
      .list()
      .then((rows) => setLocalRuntimes(Array.isArray(rows) ? rows : []))
      .catch(() => setLocalRuntimes([]));
  }, [addingType]);

  useEffect(() => {
    if (!localRuntimeId) {
      setLocalTools([]);
      return;
    }
    let active = true;
    setLocalToolsLoading(true);
    agentApi.localTools
      .list(localRuntimeId)
      .then((rows) => {
        if (active) setLocalTools(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setLocalTools([]);
      })
      .finally(() => {
        if (active) setLocalToolsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [localRuntimeId]);

  const save = async () => {
    for (const id of toRemoveIds) {
      await agentApi.instanceCapabilities.delete(id);
    }
    const items = addCaps.map((c: any) => ({
      instanceId: record.id,
      capabilityType: c.capabilityType,
      capabilityId: c.id,
    }));
    if (items.length > 0) {
      await agentApi.instanceCapabilities.batchCreate({ capabilities: items });
    }
    message.success('Saved');
    onClose();
    onSaved();
  };

  const capTypeLabel: Record<string, string> = {
    mcp: 'MCP',
    mcp_hub: intl.formatMessage({
      id: 'pages.instances.followedHubMcps',
      defaultMessage: 'Followed hub MCPs',
    }),
    skill: intl.formatMessage({ id: 'menu.capabilities.skill' }),
    skill_hub: intl.formatMessage({
      id: 'pages.instances.followedHubSkills',
      defaultMessage: 'Followed hub skills',
    }),
    cli: 'CLI',
    builtin: intl.formatMessage({ id: 'menu.capabilities.builtin' }),
    local_tool: intl.formatMessage({ id: 'desktop.localTools.title' }),
  };

  const capTypes = [
    'mcp',
    'mcp_hub',
    'skill',
    'skill_hub',
    'cli',
    'builtin',
    'local_tool',
  ];

  const fetchMap: Record<string, (params: any) => Promise<any>> = {
    mcp: (p) => agentApi.mcp.list(p),
    // Followed hub MCPs are read-only bindings: the run always reads the latest hub version.
    mcp_hub: async (p) => {
      const rows = await agentApi.mcp.followed();
      const keyword = String(p?.keyword || '').toLowerCase();
      const list = (Array.isArray(rows) ? rows : []).filter(
        (r: any) =>
          !keyword ||
          String(r.name || '')
            .toLowerCase()
            .includes(keyword),
      );
      return { records: list, total: list.length };
    },
    skill: (p) => agentApi.skill.list(p),
    // Followed hub skills are read-only bindings: the run always reads the latest hub version.
    skill_hub: async (p) => {
      const rows = await agentApi.skill.followed();
      const keyword = String(p?.keyword || '').toLowerCase();
      const list = (Array.isArray(rows) ? rows : []).filter(
        (r: any) =>
          !keyword ||
          String(r.name || '')
            .toLowerCase()
            .includes(keyword),
      );
      return { records: list, total: list.length };
    },
    cli: (p) => agentApi.cli.list(p),
  };

  const builtinName = (id: number) => {
    const tool = allBuiltin.find((b) => b.id === id);
    return builtinDisplay(tool) || `#${id}`;
  };

  const markRemove = (id: number) =>
    setToRemoveIds((prev) => new Set(prev).add(id));
  const unmarkRemove = (id: number) =>
    setToRemoveIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const toggleBuiltinPick = (id: number) => {
    if (addCaps.some((c) => c.capabilityType === 'builtin' && c.id === id)) {
      setAddCaps((prev) =>
        prev.filter((c) => !(c.capabilityType === 'builtin' && c.id === id)),
      );
    } else {
      setAddCaps((prev) => [...prev, { id, capabilityType: 'builtin' }]);
    }
  };

  const toggleLocalTool = (tool: any) => {
    if (
      addCaps.some((c) => c.capabilityType === 'local_tool' && c.id === tool.id)
    ) {
      setAddCaps((prev) =>
        prev.filter(
          (c) => !(c.capabilityType === 'local_tool' && c.id === tool.id),
        ),
      );
      return;
    }
    setAddCaps((prev) => [
      ...prev,
      {
        id: tool.id,
        name: tool.displayName || tool.name,
        capabilityType: 'local_tool',
      },
    ]);
  };

  const bindName = (cap: any) => {
    if (cap.capabilityType === 'builtin')
      return builtinName(cap.capabilityId ?? cap.id);
    if (cap.name) return cap.name;
    return `#${cap.capabilityId}`;
  };

  const selectedCaps = (type: string) => {
    const ids = new Set(
      addCaps.filter((c) => c.capabilityType === type).map((c) => c.id),
    );
    const boundIds = new Set(
      boundCaps
        .filter((c) => c.capabilityType === type)
        .map((c) => c.capabilityId),
    );
    return { ids, boundIds };
  };

  return (
    <>
      <Drawer
        title={record?.name}
        open={open}
        onClose={onClose}
        size="large"
        extra={
          <Button type="primary" onClick={save}>
            {intl.formatMessage({ id: 'pages.save', defaultMessage: 'Save' })}
          </Button>
        }
      >
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            background: '#fff7e6',
            borderRadius: 6,
            fontSize: 13,
            color: '#d46b08',
          }}
        >
          {intl.formatMessage({
            id: 'pages.instances.capabilitiesSaveHint',
            defaultMessage: 'Changes take effect only after clicking Save.',
          })}
        </div>
        <Tabs
          tabPlacement="start"
          items={capTypes.map((type) => {
            const bound = boundCaps.filter((c) => c.capabilityType === type);
            const added = addCaps.filter((c) => c.capabilityType === type);
            const autoBuiltinIds = new Set(
              allBuiltin.filter((b) => b.needConfig === false).map((b) => b.id),
            );
            const autoRows =
              type === 'builtin'
                ? allBuiltin
                    .filter((b) => b.needConfig === false)
                    .map((b) => ({
                      id: `auto-${b.id}`,
                      capabilityId: b.id,
                      capabilityType: 'builtin',
                      name: b.name,
                      displayNameCn: b.displayNameCn,
                      displayNameEn: b.displayNameEn,
                      compressEnabled: b.compressEnabled,
                      accessMode: b.accessMode,
                      securityLevel: b.securityLevel,
                      approvalScope: b.approvalScope,
                      _auto: true,
                    }))
                : [];
            const userBound =
              type === 'builtin'
                ? bound.filter((b) => !autoBuiltinIds.has(b.capabilityId))
                : bound;
            return {
              key: type,
              label: capTypeLabel[type],
              children: (
                <div>
                  <div
                    style={{
                      marginBottom: 12,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontWeight: 500 }}>
                      {intl.formatMessage({
                        id: 'pages.instances.currentCapabilities',
                        defaultMessage: 'Current',
                      })}
                    </span>
                    <Button
                      size="small"
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => setAddingType(type)}
                    >
                      {intl.formatMessage({
                        id: 'pages.instances.addCapability',
                        defaultMessage: 'Add',
                      })}
                    </Button>
                  </div>
                  <Table
                    rowKey={(r: any) =>
                      r._auto
                        ? `auto-${r.capabilityId}`
                        : r.capabilityId != null
                          ? `${type}-${r.capabilityId}`
                          : `add-${r.id}`
                    }
                    dataSource={[...autoRows, ...userBound, ...added]}
                    size="small"
                    pagination={false}
                    locale={{
                      emptyText: intl.formatMessage({
                        id: 'pages.table.empty',
                      }),
                    }}
                    columns={[
                      {
                        title: intl.formatMessage({ id: 'pages.table.name' }),
                        dataIndex: 'name',
                        ellipsis: true,
                        render: (_: any, r: any) => {
                          if (r._auto)
                            return (
                              <span
                                style={{ fontStyle: 'italic', color: '#666' }}
                              >
                                {bindName(r)}
                              </span>
                            );
                          const removed =
                            r.capabilityId != null && toRemoveIds.has(r.id);
                          return (
                            <span
                              style={
                                removed
                                  ? {
                                      textDecoration: 'line-through',
                                      color: '#999',
                                    }
                                  : undefined
                              }
                            >
                              {bindName(r)}
                            </span>
                          );
                        },
                      },
                      {
                        title: intl.formatMessage({
                          id: 'pages.capabilities.accessMode',
                          defaultMessage: 'Policy',
                        }),
                        width: 190,
                        render: (_: any, r: any) => (
                          <Space size={4} wrap>
                            {r.compressEnabled ? (
                              <Tag color="blue">compress</Tag>
                            ) : null}
                            <Tag>{r.accessMode || 'READ_WRITE'}</Tag>
                            <Tag
                              color={
                                r.securityLevel === 'L2' ? 'orange' : 'default'
                              }
                            >
                              {r.securityLevel || 'L1'}
                              {r.securityLevel === 'L2'
                                ? ` / ${r.approvalScope || 'ONCE'}`
                                : ''}
                            </Tag>
                          </Space>
                        ),
                      },
                      {
                        title: '',
                        width: 80,
                        render: (_: any, r: any) =>
                          r._auto ? (
                            <Tag
                              style={{ fontSize: 10, lineHeight: '16px' }}
                              color="blue"
                            >
                              {intl.formatMessage({
                                id: 'pages.instances.autoInclude',
                                defaultMessage: 'Built-in',
                              })}
                            </Tag>
                          ) : (
                            <Button
                              type="link"
                              danger={!toRemoveIds.has(r.id)}
                              size="small"
                              onClick={() => {
                                if (
                                  r.capabilityId != null &&
                                  r.capabilityType
                                ) {
                                  if (toRemoveIds.has(r.id)) unmarkRemove(r.id);
                                  else markRemove(r.id);
                                } else {
                                  setAddCaps((prev) =>
                                    prev.filter(
                                      (c) =>
                                        !(
                                          c.capabilityType === type &&
                                          c.id === r.id
                                        ),
                                    ),
                                  );
                                }
                              }}
                            >
                              {toRemoveIds.has(r.id) && r.capabilityId != null
                                ? intl.formatMessage({
                                    id: 'pages.instances.undoRemove',
                                    defaultMessage: 'Undo',
                                  })
                                : intl.formatMessage({
                                    id: 'pages.instances.removeCapability',
                                    defaultMessage: 'Remove',
                                  })}
                            </Button>
                          ),
                      },
                    ]}
                  />
                </div>
              ),
            };
          })}
        />
      </Drawer>
      {addingType &&
        addingType !== 'builtin' &&
        addingType !== 'local_tool' && (
        <Modal
          title={`${intl.formatMessage({ id: 'pages.instances.addCapability', defaultMessage: 'Add' })} - ${capTypeLabel[addingType]}`}
          open
          onCancel={() => setAddingType(null)}
          footer={null}
          width={800}
        >
          <CapabilityPicker
            fetchFn={fetchMap[addingType]}
            boundIds={selectedCaps(addingType).boundIds}
            addedIds={selectedCaps(addingType).ids}
            onSelect={(item) =>
              setAddCaps((prev) => [
                ...prev,
                { id: item.id, name: item.name, capabilityType: addingType },
              ])
            }
            onDeselect={(item) =>
              setAddCaps((prev) =>
                prev.filter(
                  (c) => !(c.capabilityType === addingType && c.id === item.id),
                ),
              )
            }
          />
        </Modal>
      )}
      {addingType === 'builtin' &&
        (() => {
          const already = new Set(
            addCaps
              .filter((c) => c.capabilityType === 'builtin')
              .map((c) => c.id),
          );
          const bound = new Set(
            boundCaps
              .filter((c) => c.capabilityType === 'builtin')
              .map((c) => c.capabilityId),
          );
          return (
            <Modal
              title={`${intl.formatMessage({ id: 'pages.instances.addCapability', defaultMessage: 'Add' })} - ${capTypeLabel.builtin}`}
              open
              footer={null}
              onCancel={() => setAddingType(null)}
              width={800}
            >
              <Table
                rowKey="id"
                dataSource={allBuiltin
                  .filter((b) => b.needConfig !== false)
                  .filter((b) =>
                    builtinAllowedForRole(b.id, record?.instanceRole),
                  )}
                size="small"
                pagination={false}
                locale={{
                  emptyText: intl.formatMessage({ id: 'pages.table.empty' }),
                }}
                columns={[
                  {
                    title: intl.formatMessage({ id: 'pages.table.name' }),
                    dataIndex: 'name',
                    ellipsis: true,
                    render: (_: any, record: any) => builtinDisplay(record),
                  },
                  {
                    title: intl.formatMessage({
                      id: 'pages.table.description',
                    }),
                    dataIndex: 'description',
                    ellipsis: true,
                  },
                  {
                    title: '',
                    width: 90,
                    render: (_: any, record: any) => (
                      <Button
                        size="small"
                        disabled={
                          bound.has(record.id) || already.has(record.id)
                        }
                        type={already.has(record.id) ? 'primary' : 'default'}
                        onClick={() => toggleBuiltinPick(record.id)}
                      >
                        {already.has(record.id) || bound.has(record.id)
                          ? intl.formatMessage({
                              id: 'pages.instances.selected',
                              defaultMessage: 'Selected',
                            })
                          : intl.formatMessage({
                              id: 'pages.instances.select',
                              defaultMessage: 'Select',
                            })}
                      </Button>
                    ),
                  },
                ]}
              />
            </Modal>
          );
        })()}
      {addingType === 'local_tool' && (
        <Modal
          title={`${intl.formatMessage({ id: 'pages.instances.addCapability', defaultMessage: 'Add' })} - ${capTypeLabel.local_tool}`}
          open
          footer={null}
          onCancel={() => setAddingType(null)}
          width={820}
        >
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Select
              style={{ width: '100%' }}
              placeholder={intl.formatMessage({
                id: 'pages.instances.pickLocalRuntime',
                defaultMessage: 'Select a desktop runtime',
              })}
              value={localRuntimeId}
              onChange={setLocalRuntimeId}
              options={localRuntimes.map((runtime: any) => ({
                value: runtime.id,
                label: `${runtime.name || `#${runtime.id}`} · ${
                  runtime.online
                    ? intl.formatMessage({
                        id: 'pages.instances.runtimeOnline',
                        defaultMessage: 'online',
                      })
                    : intl.formatMessage({
                        id: 'pages.instances.runtimeOffline',
                        defaultMessage: 'offline',
                      })
                }`,
              }))}
            />
            <Table
              rowKey="id"
              size="small"
              loading={localToolsLoading}
              dataSource={localTools}
              pagination={false}
              locale={{
                emptyText: intl.formatMessage({ id: 'pages.table.empty' }),
              }}
              columns={[
                {
                  title: intl.formatMessage({ id: 'pages.table.name' }),
                  dataIndex: 'displayName',
                  ellipsis: true,
                  render: (_: any, tool: any) => (
                    <Space size={4}>
                      <span>{tool.displayName || tool.name}</span>
                      <Tag>{tool.name}</Tag>
                    </Space>
                  ),
                },
                {
                  title: intl.formatMessage({
                    id: 'pages.table.description',
                  }),
                  dataIndex: 'description',
                  ellipsis: true,
                },
                {
                  title: intl.formatMessage({
                    id: 'pages.instances.localToolRisk',
                    defaultMessage: 'Risk',
                  }),
                  dataIndex: 'risk',
                  width: 90,
                },
                {
                  title: '',
                  width: 90,
                  render: (_: any, tool: any) => {
                    const isBound = boundCaps.some(
                      (c) =>
                        c.capabilityType === 'local_tool' &&
                        c.capabilityId === tool.id,
                    );
                    const isAdded = addCaps.some(
                      (c) =>
                        c.capabilityType === 'local_tool' && c.id === tool.id,
                    );
                    return (
                      <Button
                        size="small"
                        disabled={isBound || isAdded}
                        type={isAdded ? 'primary' : 'default'}
                        onClick={() => toggleLocalTool(tool)}
                      >
                        {isBound || isAdded
                          ? intl.formatMessage({
                              id: 'pages.instances.selected',
                              defaultMessage: 'Selected',
                            })
                          : intl.formatMessage({
                              id: 'pages.instances.select',
                              defaultMessage: 'Select',
                            })}
                      </Button>
                    );
                  },
                },
              ]}
            />
          </Space>
        </Modal>
      )}
    </>
  );
}
