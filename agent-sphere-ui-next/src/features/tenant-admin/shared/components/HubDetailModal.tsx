import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Modal, Spin } from 'antd';
import type { ReactNode } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { HUB_KIND, type HubKind } from '@/constants/status';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import { toErrorMessage } from '@/services/http';
import { TENANT_ADMIN_QUERY_KEYS } from '../../tenantAdmin.constants';

interface HubDetailModalProps {
  open: boolean;
  kind: HubKind;
  hubId: number | null;
  fallbackName?: string;
  onClose: () => void;
}

interface DetailRow {
  labelKey: string;
  value: ReactNode;
}

function fetchDetail(kind: HubKind, hubId: number) {
  if (kind === HUB_KIND.MCP) return capabilityApi.mcpHubDetail(hubId);
  if (kind === HUB_KIND.SKILL) return capabilityApi.skillHubDetail(hubId);
  return capabilityApi.cliHubDetail(hubId);
}

export function HubDetailModal({
  open,
  kind,
  hubId,
  fallbackName,
  onClose,
}: HubDetailModalProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const detailQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.HUB(
      tenantId,
      'detail',
      kind,
      hubId,
    ),
    queryFn: () => fetchDetail(kind, hubId as number),
    enabled: open && hubId != null,
  });

  const detail = (detailQuery.data || {}) as Record<string, any>;
  const rows: DetailRow[] = [
    {
      labelKey: 'common.name',
      value: detail.name || fallbackName || '-',
    },
    {
      labelKey: 'common.description',
      value: detail.description || '-',
    },
    {
      labelKey: 'resources.scope.label',
      value: detail.scopeKind ? (
        <ResourceScopeBadge scope={detail.scopeKind} />
      ) : (
        '-'
      ),
    },
    {
      labelKey: 'hub.publisher',
      value: detail.publisherName || '-',
    },
    {
      labelKey: 'tenantAdmin.capabilities.version',
      value: detail.version != null ? `v${detail.version}` : '-',
    },
    {
      labelKey: 'tenantAdmin.capabilities.metrics',
      value: intl.formatMessage(
        { id: 'tenantAdmin.capabilities.metricsValue' },
        {
          follows: detail.followCount ?? 0,
          installs: detail.installCount ?? 0,
        },
      ),
    },
  ];

  if (kind === HUB_KIND.MCP) {
    rows.push(
      {
        labelKey: 'capabilities.serverUrl',
        value: detail.serverUrl || '-',
      },
      {
        labelKey: 'capabilities.serverType',
        value: detail.serverType || '-',
      },
    );
  }
  if (kind === HUB_KIND.SKILL) {
    rows.push({
      labelKey: 'tenantAdmin.capabilities.definition',
      value: detail.definition ? (
        <pre>{detail.definition}</pre>
      ) : (
        '-'
      ),
    });
  }
  if (kind === HUB_KIND.CLI) {
    rows.push(
      {
        labelKey: 'capabilities.commandTemplate',
        value: detail.commandTemplate ? (
          <pre>{detail.commandTemplate}</pre>
        ) : (
          '-'
        ),
      },
      {
        labelKey: 'capabilities.workingDir',
        value: detail.workingDir || '-',
      },
      {
        labelKey: 'capabilities.paramSchema',
        value: detail.paramSchema ? (
          <pre>{detail.paramSchema}</pre>
        ) : (
          '-'
        ),
      },
    );
  }

  return (
    <Modal
      open={open}
      title={
        detail.name ||
        fallbackName ||
        intl.formatMessage({ id: 'tenantAdmin.capabilities.detailTitle' })
      }
      footer={null}
      onCancel={onClose}
      width={760}
      destroyOnHidden
    >
      {detailQuery.isLoading ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : detailQuery.isError ? (
        <div className="empty-block">
          {toErrorMessage(
            detailQuery.error,
            intl.formatMessage({ id: 'tenantAdmin.state.loadFailed' }),
          )}
        </div>
      ) : (
        <div className="shared-hub-detail">
          {rows.map((row) => (
            <div className="shared-hub-detail-row" key={row.labelKey}>
              <span className="shared-hub-detail-label">
                {intl.formatMessage({ id: row.labelKey })}
              </span>
              <span className="shared-hub-detail-value">{row.value}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
