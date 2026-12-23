import {
  ApiOutlined,
  BulbOutlined,
  CodeOutlined,
  DeleteOutlined,
  PlusOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Drawer,
  Empty,
  Input,
  Select,
  Spin,
  Tabs,
  Typography,
} from 'antd';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import { CAPABILITY_BINDING_TYPES } from '../constants';

export type CapabilityDrawerTab = 'view' | 'add';

const TYPE_TONES: Record<string, TagTone> = {
  mcp: 'blue',
  skill: 'purple',
  cli: 'teal',
  builtin: 'amber',
};

const TYPE_ICONS: Record<string, ReactNode> = {
  mcp: <ApiOutlined />,
  skill: <BulbOutlined />,
  cli: <CodeOutlined />,
  builtin: <ThunderboltOutlined />,
};

interface CapabilityOption {
  id: number;
  label: string;
  description?: string;
}

interface WorkerCapabilityDrawerProps {
  open: boolean;
  instanceId?: number;
  instanceName?: string;
  initialTab?: CapabilityDrawerTab;
  readOnly?: boolean;
  hint?: string;
  onClose: () => void;
  onSaved: () => void;
}

export function WorkerCapabilityDrawer({
  open,
  instanceId,
  instanceName,
  initialTab = 'view',
  readOnly = false,
  hint,
  onClose,
  onSaved,
}: WorkerCapabilityDrawerProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [activeTab, setActiveTab] = useState<CapabilityDrawerTab>(initialTab);
  const [bindingType, setBindingType] = useState<string>(
    CAPABILITY_BINDING_TYPES[0],
  );
  const [selectedId, setSelectedId] = useState<number>();
  const [boundKeyword, setBoundKeyword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActiveTab(readOnly && initialTab === 'add' ? 'view' : initialTab);
    setBindingType(CAPABILITY_BINDING_TYPES[0]);
    setSelectedId(undefined);
    setBoundKeyword('');
  }, [open, initialTab, readOnly]);

  const boundQuery = useQuery({
    queryKey: instanceQueryKeys.workerCapabilities(tenantId, instanceId),
    queryFn: () => instanceApi.capabilitiesFull(instanceId as number),
    enabled: open && Boolean(instanceId),
  });
  const builtinQuery = useQuery({
    queryKey: instanceQueryKeys.workerBuiltinCatalog(tenantId),
    queryFn: () => capabilityApi.builtinList(),
    enabled: open,
  });
  const optionsQuery = useQuery({
    queryKey: instanceQueryKeys.workerCapabilityOptions(
      tenantId,
      bindingType,
      intl.locale,
    ),
    enabled: open,
    queryFn: async (): Promise<CapabilityOption[]> => {
      if (bindingType === 'mcp') {
        const page = await capabilityApi.mcpPage({
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (page.records || []).map((item: any) => ({
          id: Number(item.id),
          label: item.name || `#${item.id}`,
          description: item.description || item.serverUrl,
        }));
      }
      if (bindingType === 'skill') {
        const page = await capabilityApi.skillPage({
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (page.records || []).map((item: any) => ({
          id: Number(item.id),
          label: item.name || `#${item.id}`,
          description: item.description,
        }));
      }
      if (bindingType === 'cli') {
        const page = await capabilityApi.cliPage({
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (page.records || []).map((item: any) => ({
          id: Number(item.id),
          label: item.name || `#${item.id}`,
          description: item.description,
        }));
      }
      const rows = (await capabilityApi.builtinList()) || [];
      return rows
        .filter((item: any) => item?.needConfig !== false)
        .map((item: any) => ({
          id: Number(item.id),
          label:
            intl.locale === 'en-US'
              ? item.displayNameEn || item.name || `#${item.id}`
              : item.displayNameCn || item.name || `#${item.id}`,
          description: item.description,
        }));
    },
  });

  const builtinMap = useMemo(() => {
    const map = new Map<number, any>();
    for (const item of builtinQuery.data ?? []) map.set(Number(item.id), item);
    return map;
  }, [builtinQuery.data]);

  const boundRows = useMemo(
    () => (Array.isArray(boundQuery.data) ? boundQuery.data : []),
    [boundQuery.data],
  );
  const boundKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const row of boundRows) {
      keys.add(`${row.capabilityType}:${Number(row.capabilityId)}`);
    }
    return keys;
  }, [boundRows]);
  const availableOptions = useMemo(
    () =>
      (optionsQuery.data ?? []).filter(
        (option) => !boundKeys.has(`${bindingType}:${Number(option.id)}`),
      ),
    [optionsQuery.data, bindingType, boundKeys],
  );
  const selectedOption = availableOptions.find(
    (option) => option.id === selectedId,
  );

  const bindingLabel = (binding: any) => {
    const type = String(binding.capabilityType || '');
    if (type === 'builtin') {
      const builtin = builtinMap.get(Number(binding.capabilityId));
      if (builtin) {
        return intl.locale === 'en-US'
          ? builtin.displayNameEn || builtin.name || `#${binding.capabilityId}`
          : builtin.displayNameCn || builtin.name || `#${binding.capabilityId}`;
      }
    }
    return binding.name || binding.capabilityKey || `#${binding.capabilityId}`;
  };

  const normalizedKeyword = boundKeyword.trim().toLowerCase();
  const filteredBoundRows = boundRows.filter((binding: any) => {
    if (!normalizedKeyword) return true;
    const text = `${bindingLabel(binding)} ${binding.capabilityType || ''}`;
    return text.toLowerCase().includes(normalizedKeyword);
  });

  const typeLabel = (type: string) =>
    intl.formatMessage({
      id: `capabilities.bindingType.${type}`,
      defaultMessage: type,
    });

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.workerCapabilities(tenantId, instanceId),
    });
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.all(tenantId),
    });
    onSaved();
  };

  const bindCapability = async () => {
    if (!instanceId || selectedId == null || submitting) return;
    setSubmitting(true);
    try {
      await instanceApi.bindCapabilities([
        {
          instanceId,
          capabilityType: bindingType,
          capabilityId: selectedId,
        },
      ]);
      setSelectedId(undefined);
      message.success(
        intl.formatMessage({ id: 'collab.capability.boundSuccess' }),
      );
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.capability.actionFailed' }),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const unbindCapability = (binding: any) => {
    if (!binding?.id) return;
    modal.confirm({
      title: intl.formatMessage(
        { id: 'collab.capability.removeTitle' },
        { name: bindingLabel(binding) },
      ),
      content: intl.formatMessage({ id: 'collab.capability.removeConfirm' }),
      okText: intl.formatMessage({ id: 'collab.capability.remove' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      onOk: async () => {
        try {
          await instanceApi.unbindCapability(Number(binding.id));
          message.success(
            intl.formatMessage({ id: 'collab.capability.unboundSuccess' }),
          );
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'collab.capability.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const viewPane = (
    <div className="collab-capability-pane">
      <Input
        allowClear
        prefix={<SearchOutlined />}
        value={boundKeyword}
        placeholder={intl.formatMessage({
          id: 'collab.capability.searchPlaceholder',
        })}
        onChange={(event) => setBoundKeyword(event.target.value)}
      />
      <Spin spinning={boundQuery.isLoading}>
        {filteredBoundRows.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={intl.formatMessage({
              id: normalizedKeyword
                ? 'collab.capability.searchEmpty'
                : 'collab.capability.empty',
            })}
          />
        ) : (
          <div className="collab-capability-list">
            {filteredBoundRows.map((binding: any) => {
              const type = String(binding.capabilityType || 'unknown');
              return (
                <div
                  className="collab-capability-row"
                  key={`${type}-${binding.capabilityId ?? binding.id}`}
                >
                  <div className="collab-capability-row-main">
                    <span className="collab-capability-name">
                      {bindingLabel(binding)}
                    </span>
                    <TagPill tone={TYPE_TONES[type] || 'default'}>
                      {typeLabel(type)}
                    </TagPill>
                  </div>
                  {!readOnly && binding.id ? (
                    <Button
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      className="collab-capability-unbind"
                      onClick={() => unbindCapability(binding)}
                    >
                      {intl.formatMessage({
                        id: 'collab.capability.remove',
                      })}
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Spin>
    </div>
  );

  const addPane = (
    <div className="collab-capability-pane">
      <div className="collab-capability-add-card">
        <div className="collab-capability-add-head">
          <span className="collab-capability-add-icon">
            <PlusOutlined />
          </span>
          <div>
            <div className="collab-capability-add-title">
              {intl.formatMessage({ id: 'collab.capability.add' })}
            </div>
            <div className="collab-field-hint">
              {intl.formatMessage({ id: 'collab.capability.addHint' })}
            </div>
          </div>
        </div>

        <div className="collab-capability-field">
          <div className="collab-capability-field-label">
            {intl.formatMessage({ id: 'collab.capability.typeLabel' })}
          </div>
          <div className="collab-capability-type-grid">
            {CAPABILITY_BINDING_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`collab-capability-type-btn ${bindingType === type ? 'active' : ''}`}
                onClick={() => {
                  setBindingType(type);
                  setSelectedId(undefined);
                }}
              >
                <span className="collab-capability-type-icon">
                  {TYPE_ICONS[type]}
                </span>
                <span>{typeLabel(type)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="collab-capability-field">
          <div className="collab-capability-field-label">
            {intl.formatMessage({ id: 'collab.capability.choose' })}
          </div>
          <Select
            style={{ width: '100%' }}
            size="large"
            showSearch
            allowClear
            optionFilterProp="label"
            loading={optionsQuery.isLoading}
            value={selectedId}
            placeholder={intl.formatMessage({
              id: 'collab.capability.choose',
            })}
            options={availableOptions.map((option) => ({
              value: option.id,
              label: option.label,
            }))}
            onChange={(value?: number) => setSelectedId(value)}
          />
          {selectedOption?.description ? (
            <div className="collab-field-hint">
              {selectedOption.description}
            </div>
          ) : null}
        </div>

        <Button
          type="primary"
          block
          size="large"
          icon={<PlusOutlined />}
          loading={submitting}
          disabled={selectedId == null}
          className="collab-capability-add-submit"
          onClick={() => void bindCapability()}
        >
          {intl.formatMessage({ id: 'collab.capability.addButton' })}
        </Button>
        {!optionsQuery.isLoading && availableOptions.length === 0 ? (
          <Typography.Paragraph
            type="secondary"
            style={{ margin: 0, fontSize: 12, textAlign: 'center' }}
          >
            {intl.formatMessage({ id: 'collab.capability.noOptions' })}
          </Typography.Paragraph>
        ) : null}
      </div>
    </div>
  );

  return (
    <Drawer
      open={open}
      width={540}
      onClose={onClose}
      destroyOnHidden
      rootClassName="collab-capability-drawer"
      styles={{ body: { padding: 0, overflow: 'hidden' } }}
      title={`${instanceName || 'Worker'} · ${intl.formatMessage({
        id: 'collab.capability.title',
      })}`}
    >
      <div className="collab-capability-body">
        <div className="collab-capability-warning">
          {hint || intl.formatMessage({ id: 'collab.capability.hint' })}
        </div>
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as CapabilityDrawerTab)}
          className="collab-capability-tabs"
          items={[
            {
              key: 'view',
              label: (
                <span className="collab-capability-tab-label">
                  {intl.formatMessage({ id: 'collab.capability.view' })}
                  <span className="collab-capability-tab-count">
                    {boundRows.length}
                  </span>
                </span>
              ),
              children: viewPane,
            },
            ...(readOnly
              ? []
              : [
                  {
                    key: 'add',
                    label: intl.formatMessage({ id: 'collab.capability.add' }),
                    children: addPane,
                  },
                ]),
          ]}
        />
      </div>
    </Drawer>
  );
}
