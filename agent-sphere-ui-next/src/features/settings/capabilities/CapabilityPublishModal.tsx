import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Modal, Select, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import {
  CAPABILITY_TYPE,
  type CapabilityType,
  type HubScopeKind,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import {
  type CapabilityRecord,
  capabilityPublishStateQueryKey,
  getCapabilityPublishMeta,
  getHubScopeLabelKey,
  getPublishStateView,
} from './model';

export interface CapabilityPublishModalProps {
  open: boolean;
  type: CapabilityType;
  record: CapabilityRecord | null;
  targets: HubScopeKind[];
  canPublish: boolean;
  onCancel: () => void;
  onPublished: () => void;
}

export function CapabilityPublishModal({
  open,
  type,
  record,
  targets,
  canPublish,
  onCancel,
  onPublished,
}: CapabilityPublishModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const [selectedScope, setSelectedScope] = useState<HubScopeKind | ''>('');
  const [submitting, setSubmitting] = useState(false);
  const targetsKey = targets.join('|');
  const recordId = record?.id != null ? Number(record.id) : undefined;
  const supportsStateQuery = type !== CAPABILITY_TYPE.BUILTIN;

  useEffect(() => {
    if (!open) return;
    setSelectedScope((current) => {
      const normalized = current || '';
      if (targets.includes(normalized as HubScopeKind)) {
        return normalized as HubScopeKind;
      }
      return targets[0] || '';
    });
  }, [open, recordId, targetsKey]);

  const publishStateQuery = useQuery({
    queryKey: capabilityPublishStateQueryKey(tenantId, type, recordId),
    queryFn: () => {
      if (type === CAPABILITY_TYPE.MCP) {
        return capabilityApi.mcpPublishState(recordId as number);
      }
      if (type === CAPABILITY_TYPE.SKILL) {
        return capabilityApi.skillPublishState(recordId as number);
      }
      return capabilityApi.cliPublishState(recordId as number);
    },
    enabled: open && Boolean(recordId) && supportsStateQuery,
  });

  const meta = record ? getCapabilityPublishMeta(type, record) : null;
  const view = meta
    ? getPublishStateView(
        meta,
        supportsStateQuery ? publishStateQuery.data : null,
      )
    : null;
  const version = view?.hubVersion ?? '-';
  const stateScopeKey = view?.scopeKind
    ? getHubScopeLabelKey(view.scopeKind)
    : '';
  const isPublished = Boolean(
    meta?.isPublishedByMe ||
      (supportsStateQuery && publishStateQuery.data?.published),
  );
  const canSubmit =
    canPublish &&
    targets.length > 0 &&
    Boolean(selectedScope) &&
    Boolean(record);

  const submitPublish = async () => {
    if (!record || record.id == null) return;
    if (!canPublish) {
      message.error(
        intl.formatMessage({ id: 'capabilities.publishNoPermission' }),
      );
      return;
    }
    if (!selectedScope || targets.length === 0) {
      message.error(intl.formatMessage({ id: 'capabilities.publishNoTarget' }));
      return;
    }
    if (type === CAPABILITY_TYPE.BUILTIN) return;
    setSubmitting(true);
    try {
      const id = Number(record.id);
      if (type === CAPABILITY_TYPE.MCP) {
        await capabilityApi.mcpPublish(id, selectedScope);
      } else if (type === CAPABILITY_TYPE.SKILL) {
        await capabilityApi.skillPublish(id, selectedScope);
      } else {
        await capabilityApi.cliPublish(id, selectedScope);
      }
      message.success(
        intl.formatMessage({ id: 'capabilities.publishSuccess' }),
      );
      onPublished();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.actionFailed' }),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      className="c-end-form-modal capability-publish-modal"
      open={open}
      title={intl.formatMessage({ id: 'capabilities.publishModalTitle' })}
      onCancel={onCancel}
      onOk={() => void submitPublish()}
      okText={intl.formatMessage({
        id: isPublished ? 'capabilities.republish' : 'common.publish',
      })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      okButtonProps={{ disabled: !canSubmit }}
      confirmLoading={submitting}
      destroyOnHidden
    >
      <p className="faint">{record?.name}</p>
      {!canPublish ? (
        <Alert
          type="error"
          showIcon
          message={intl.formatMessage({
            id: 'capabilities.publishNoPermission',
          })}
        />
      ) : null}
      {targets.length === 0 ? (
        <Alert
          type="error"
          showIcon
          message={intl.formatMessage({ id: 'capabilities.publishNoTarget' })}
        />
      ) : null}
      {meta ? (
        <div className="inline-actions publish-state-row">
          <span className="faint">
            {intl.formatMessage({ id: 'capabilities.publishState' })}
          </span>
          {view?.status === 'published' ? (
            <TagPill tone="blue">
              {intl.formatMessage(
                { id: 'capabilities.hubPublished' },
                { version },
              )}
            </TagPill>
          ) : null}
          {view?.status === 'outdated' ? (
            <TagPill tone="amber">
              {intl.formatMessage(
                { id: 'capabilities.hubOutdated' },
                { version },
              )}
            </TagPill>
          ) : null}
          {view?.status === 'local' ? (
            <TagPill>
              {intl.formatMessage({ id: 'capabilities.localOnly' })}
            </TagPill>
          ) : null}
          {meta.isInstalledCopy || view?.status === 'installed' ? (
            <TagPill tone="purple">
              {intl.formatMessage({ id: 'capabilities.installedFromHub' })}
            </TagPill>
          ) : null}
          {stateScopeKey ? (
            <TagPill
              tone={
                view?.scopeKind === RESOURCE_SCOPE.PLATFORM ? 'purple' : 'blue'
              }
            >
              {intl.formatMessage({ id: stateScopeKey })}
            </TagPill>
          ) : null}
          {supportsStateQuery && publishStateQuery.isFetching ? (
            <Spin size="small" />
          ) : null}
        </div>
      ) : null}
      <div className="publish-scope-field">
        <div className="mcp-call-label">
          {intl.formatMessage({ id: 'hub.publishScope' })}
        </div>
        <Select
          style={{ width: '100%' }}
          value={selectedScope || undefined}
          onChange={(value) => setSelectedScope(value)}
          disabled={targets.length <= 1}
          placeholder={intl.formatMessage({ id: 'hub.publishScope' })}
          options={targets.map((item) => ({
            value: item,
            label: intl.formatMessage({ id: getHubScopeLabelKey(item) }),
          }))}
        />
        {selectedScope === RESOURCE_SCOPE.ENTERPRISE ? (
          <p className="faint">
            {intl.formatMessage({ id: 'capabilities.publishEnterpriseHint' })}
          </p>
        ) : null}
        {selectedScope === RESOURCE_SCOPE.PLATFORM ? (
          <p className="faint">
            {intl.formatMessage({ id: 'capabilities.publishPlatformHint' })}
          </p>
        ) : null}
      </div>
      {type === CAPABILITY_TYPE.MCP ? (
        <Alert
          type="warning"
          showIcon
          className="publish-auth-warning"
          message={intl.formatMessage({
            id: 'capabilities.publishAuthConfigWarning',
          })}
        />
      ) : null}
    </Modal>
  );
}
