import {
  ApiOutlined,
  BulbOutlined,
  CheckOutlined,
  CloseOutlined,
  CodeOutlined,
  DesktopOutlined,
  LinkOutlined,
  PlusOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Modal, Spin } from 'antd';
import { useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import {
  ACCESS_MODE_LABEL_KEYS,
  SECURITY_LEVEL_LABEL_KEYS,
} from '@/constants/status';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { deviceApi } from '@/services/agentSphere/devices';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import {
  ACCESS_MODE_FALLBACK_LABEL_KEY,
  BINDING_CATEGORY_ORDER,
  BINDING_TYPE,
  BUILTIN_BINDING_TYPE,
  HUB_BINDING_TYPES,
  SECURITY_LEVEL_FALLBACK_LABEL_KEY,
} from '../constants';
import {
  bindingMatchesKeyword,
  bindingOptionKey,
  bindingTypeLabelKey,
} from '../model';

interface PendingBindingOption {
  key: string;
  type: string;
  value: string;
  label: string;
  description?: string;
  accessMode?: string;
  securityLevel?: string;
}

interface InstanceBindingModalProps {
  target: any;
  canBind: boolean;
  canUnbind: boolean;
  onClose: () => void;
  onChanged: () => void;
}

function bindingTypeIcon(type: unknown) {
  switch (String(type || '')) {
    case BINDING_TYPE.SKILL:
      return <BulbOutlined />;
    case BINDING_TYPE.CLI:
      return <CodeOutlined />;
    case BINDING_TYPE.BUILTIN:
      return <ThunderboltOutlined />;
    case BINDING_TYPE.LOCAL_TOOL:
      return <DesktopOutlined />;
    default:
      return <ApiOutlined />;
  }
}

export function InstanceBindingModal({
  target,
  canBind,
  canUnbind,
  onClose,
  onChanged,
}: InstanceBindingModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [bindingType, setBindingType] = useState<string>(BINDING_TYPE.MCP);
  const [boundType, setBoundType] = useState('');
  const [boundKeyword, setBoundKeyword] = useState('');
  const [bindingKeyword, setBindingKeyword] = useState('');
  const [pendingBindings, setPendingBindings] = useState<
    PendingBindingOption[]
  >([]);
  const [bindingSubmitting, setBindingSubmitting] = useState(false);

  const boundQuery = useQuery({
    queryKey: instanceQueryKeys.capabilitiesFull(tenantId, target?.id),
    queryFn: ({ signal }) =>
      instanceApi.capabilitiesFull(target.id, { signal }),
    enabled: Boolean(target?.id),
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
      if (bindingType === BINDING_TYPE.MCP) {
        const pageData = await capabilityApi.mcpPage({
          page: PAGINATION.DEFAULT_PAGE,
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
      if (bindingType === BINDING_TYPE.MCP_HUB) {
        const rows = await capabilityApi.mcpHubFollowed();
        return (rows || []).map((item: any) =>
          withDetails(
            { ...item, description: item.description || item.serverUrl },
            String(item.id),
            item.name,
          ),
        );
      }
      if (bindingType === BINDING_TYPE.SKILL) {
        const pageData = await capabilityApi.skillPage({
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (pageData.records || []).map((item: any) =>
          withDetails(item, String(item.id), item.name),
        );
      }
      if (bindingType === BINDING_TYPE.SKILL_HUB) {
        const rows = await capabilityApi.skillHubFollowed();
        return (rows || []).map((item: any) =>
          withDetails(item, String(item.id), item.name),
        );
      }
      if (bindingType === BINDING_TYPE.CLI) {
        const pageData = await capabilityApi.cliPage({
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.SELECTOR_LIMIT,
        });
        return (pageData.records || []).map((item: any) =>
          withDetails(item, String(item.id), item.name),
        );
      }
      if (bindingType === BINDING_TYPE.BUILTIN) {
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
    enabled: Boolean(target),
  });
  const builtinCatalogQuery = useQuery({
    queryKey: instanceQueryKeys.builtinCatalog(tenantId),
    queryFn: () => capabilityApi.builtinList(),
    enabled: Boolean(target),
  });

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
      type === BINDING_TYPE.LOCAL_TOOL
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
  function boundName(binding: any): string {
    if (binding.capabilityType === BUILTIN_BINDING_TYPE) {
      return intl.locale === 'en-US'
        ? binding.displayNameEn || binding.name || `#${binding.capabilityId}`
        : binding.displayNameCn || binding.name || `#${binding.capabilityId}`;
    }
    if (binding.capabilityType === BINDING_TYPE.LOCAL_TOOL) {
      return (
        binding.displayNameCn || binding.capabilityKey || binding.name || '-'
      );
    }
    return binding.name || `#${binding.capabilityId}`;
  }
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
    (Boolean(target) && builtinCatalogQuery.isLoading);
  const availableOptions = bindingOptionsQuery.data || [];
  const filteredBindingOptions = availableOptions.filter((option: any) =>
    bindingMatchesKeyword(bindingKeyword, [
      option.label,
      option.description,
      option.value,
    ]),
  );

  const bindingTypeOptions = useMemo(
    () =>
      BINDING_CATEGORY_ORDER.map((type) => ({
        value: type,
        label: intl.formatMessage({ id: bindingTypeLabelKey(type) }),
      })),
    [intl],
  );
  const isHubBindingType = HUB_BINDING_TYPES.includes(
    bindingType as (typeof HUB_BINDING_TYPES)[number],
  );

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
    if (!target || !pendingBindings.length || bindingSubmitting) return;
    setBindingSubmitting(true);
    try {
      await instanceApi.bindCapabilities(
        pendingBindings.map((item) => {
          const isLocal = item.type === BINDING_TYPE.LOCAL_TOOL;
          return {
            instanceId: target.id,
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
        queryKey: instanceQueryKeys.capabilitiesFull(tenantId, target.id),
      });
      onChanged();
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
    if (!target || !binding.id) return;
    try {
      await instanceApi.unbindCapability(binding.id);
      message.success(intl.formatMessage({ id: 'instances.bindingRemoved' }));
      void queryClient.invalidateQueries({
        queryKey: instanceQueryKeys.capabilitiesFull(tenantId, target.id),
      });
      onChanged();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    }
  };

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
                    ACCESS_MODE_FALLBACK_LABEL_KEY,
                })}
              </TagPill>
            ) : null}
            {record.securityLevel ? (
              <TagPill tone="amber">
                {intl.formatMessage({
                  id:
                    SECURITY_LEVEL_LABEL_KEYS[record.securityLevel] ||
                    SECURITY_LEVEL_FALLBACK_LABEL_KEY,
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
    <Modal
      open
      centered
      className="instance-binding-modal"
      title={
        <div className="instance-binding-modal-title">
          <span className="instance-binding-modal-title-icon">
            <LinkOutlined />
          </span>
          <div className="instance-binding-modal-heading">
            <strong>
              {target?.name ||
                intl.formatMessage({ id: 'instances.capabilities' })}
            </strong>
            <span>{intl.formatMessage({ id: 'instances.capabilities' })}</span>
          </div>
        </div>
      }
      onCancel={onClose}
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
                        id: bindingTypeLabelKey(group.type),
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
                {isHubBindingType ? (
                  <div className="binding-hub-hint faint">
                    {intl.formatMessage({ id: 'instances.followedHubHint' })}
                  </div>
                ) : null}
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
                                        ] || ACCESS_MODE_FALLBACK_LABEL_KEY,
                                    })}
                                  </TagPill>
                                ) : null}
                                {option.securityLevel ? (
                                  <TagPill tone="amber">
                                    {intl.formatMessage({
                                      id:
                                        SECURITY_LEVEL_LABEL_KEYS[
                                          option.securityLevel
                                        ] || SECURITY_LEVEL_FALLBACK_LABEL_KEY,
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
                            : isHubBindingType
                              ? 'instances.followedHubEmpty'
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
                                id: bindingTypeLabelKey(item.type),
                              })}
                            </span>
                            {item.accessMode ? (
                              <TagPill tone="blue">
                                {intl.formatMessage({
                                  id:
                                    ACCESS_MODE_LABEL_KEYS[item.accessMode] ||
                                    ACCESS_MODE_FALLBACK_LABEL_KEY,
                                })}
                              </TagPill>
                            ) : null}
                            {item.securityLevel ? (
                              <TagPill tone="amber">
                                {intl.formatMessage({
                                  id:
                                    SECURITY_LEVEL_LABEL_KEYS[
                                      item.securityLevel
                                    ] || SECURITY_LEVEL_FALLBACK_LABEL_KEY,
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
  );
}
