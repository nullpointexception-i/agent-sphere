import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Drawer,
  Empty,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { instanceApi } from '@/services/agentSphere/instances';
import { toErrorMessage } from '@/services/http';
import { CAPABILITY_BINDING_TYPES } from '../constants';

const TYPE_TONES: Record<string, TagTone> = {
  mcp: 'blue',
  skill: 'purple',
  cli: 'teal',
  builtin: 'amber',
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
  onClose: () => void;
  onSaved: () => void;
}

export function WorkerCapabilityDrawer({
  open,
  instanceId,
  instanceName,
  onClose,
  onSaved,
}: WorkerCapabilityDrawerProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const [bindingType, setBindingType] = useState<string>(
    CAPABILITY_BINDING_TYPES[0],
  );
  const [selectedId, setSelectedId] = useState<number>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBindingType(CAPABILITY_BINDING_TYPES[0]);
    setSelectedId(undefined);
  }, [open]);

  const boundQuery = useQuery({
    queryKey: ['worker-capabilities', instanceId],
    queryFn: () => instanceApi.capabilitiesFull(instanceId as number),
    enabled: open && Boolean(instanceId),
  });
  const builtinQuery = useQuery({
    queryKey: ['worker-builtin-catalog'],
    queryFn: () => capabilityApi.builtinList(),
    enabled: open,
  });
  const optionsQuery = useQuery({
    queryKey: ['worker-capability-options', bindingType, intl.locale],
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

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ['worker-capabilities', instanceId],
    });
    void queryClient.invalidateQueries({ queryKey: ['instances-all'] });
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

  return (
    <Drawer
      open={open}
      width={520}
      onClose={onClose}
      destroyOnHidden
      rootClassName="collab-capability-drawer"
      title={`${instanceName || 'Worker'} · ${intl.formatMessage({
        id: 'collab.training.workerCapabilities',
      })}`}
    >
      <div className="collab-capability-body">
        <div className="collab-training-warning">
          {intl.formatMessage({ id: 'collab.capability.hint' })}
        </div>

        <section className="collab-capability-section">
          <div className="collab-capability-section-title">
            {intl.formatMessage({ id: 'collab.capability.bound' })}
          </div>
          <Spin spinning={boundQuery.isLoading}>
            {boundRows.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={intl.formatMessage({
                  id: 'collab.capability.empty',
                })}
              />
            ) : (
              <div className="collab-capability-list">
                {boundRows.map((binding: any) => {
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
                          {intl.formatMessage({
                            id: `capabilities.bindingType.${type}`,
                            defaultMessage: type,
                          })}
                        </TagPill>
                      </div>
                      {binding.id ? (
                        <Button
                          danger
                          size="small"
                          icon={<DeleteOutlined />}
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
        </section>

        <section className="collab-capability-section">
          <div className="collab-capability-section-title">
            {intl.formatMessage({ id: 'collab.capability.add' })}
          </div>
          <Space direction="vertical" style={{ width: '100%' }} size={10}>
            <Select
              style={{ width: '100%' }}
              value={bindingType}
              options={CAPABILITY_BINDING_TYPES.map((type) => ({
                value: type,
                label: intl.formatMessage({
                  id: `capabilities.bindingType.${type}`,
                  defaultMessage: type,
                }),
              }))}
              onChange={(value: string) => {
                setBindingType(value);
                setSelectedId(undefined);
              }}
            />
            <Select
              style={{ width: '100%' }}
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
            <Button
              type="primary"
              block
              icon={<PlusOutlined />}
              loading={submitting}
              disabled={selectedId == null}
              onClick={() => void bindCapability()}
            >
              {intl.formatMessage({ id: 'collab.capability.addButton' })}
            </Button>
          </Space>
          {!optionsQuery.isLoading && availableOptions.length === 0 ? (
            <Typography.Paragraph
              type="secondary"
              style={{ marginTop: 10, marginBottom: 0, fontSize: 12 }}
            >
              {intl.formatMessage({ id: 'collab.capability.noOptions' })}
            </Typography.Paragraph>
          ) : null}
        </section>
      </div>
    </Drawer>
  );
}
