import { ToolOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Alert } from 'antd';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { TOOL_RISK } from '@/constants/status';
import type { DeviceToolCatalogItem } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import { toolRiskTone } from './localDevicesModel';

export interface DeviceCatalogSectionProps {
  catalog: DeviceToolCatalogItem[];
  loading: boolean;
  error?: unknown;
}

export function DeviceCatalogSection({
  catalog,
  loading,
  error,
}: DeviceCatalogSectionProps) {
  const intl = useIntl();

  return (
    <section className="local-devices-section">
      <div className="local-devices-section-head">
        <div>
          <h4 className="local-devices-section-title">
            <ToolOutlined />
            <span>{intl.formatMessage({ id: 'devices.tools' })}</span>
            <span className="local-devices-section-count">{catalog.length}</span>
          </h4>
          <p className="local-devices-section-desc">
            {intl.formatMessage({
              id: 'desktop.localDevices.catalog.description',
            })}
          </p>
        </div>
      </div>

      {error ? (
        <Alert
          type="error"
          showIcon
          title={intl.formatMessage({
            id: 'desktop.localDevices.catalog.loadFailed',
          })}
          description={toErrorMessage(
            error,
            intl.formatMessage({ id: 'desktop.common.actionFailed' }),
          )}
        />
      ) : null}

      <div className="local-devices-card">
        <DataTable<DeviceToolCatalogItem>
          rowKey={(item) => String(item.id ?? item.name ?? '')}
          loading={loading}
          dataSource={catalog}
          locale={{
            emptyText: intl.formatMessage({ id: 'devices.toolsEmpty' }),
          }}
          columns={[
            {
              title: intl.formatMessage({
                id: 'desktop.localDevices.catalog.tool',
              }),
              dataIndex: 'name',
              render: (_value, tool) => (
                <div className="local-devices-catalog-tool">
                  <strong>{tool.displayName || tool.name || '-'}</strong>
                  {tool.description ? (
                    <span>{tool.description}</span>
                  ) : null}
                </div>
              ),
            },
            {
              title: intl.formatMessage({ id: 'devices.risk' }),
              dataIndex: 'risk',
              width: 120,
              render: (_value, tool) => (
                <TagPill tone={toolRiskTone(tool.risk)}>
                  {intl.formatMessage({
                    id: `devices.riskValue.${tool.risk || TOOL_RISK.READ}`,
                  })}
                </TagPill>
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.version' }),
              dataIndex: 'version',
              width: 120,
              render: (value?: string) => value || '-',
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'enabled',
              width: 120,
              render: (value?: boolean) => (
                <TagPill tone={value === false ? 'default' : 'green'}>
                  {intl.formatMessage({
                    id:
                      value === false
                        ? 'desktop.localDevices.catalog.disabled'
                        : 'desktop.localDevices.catalog.enabled',
                  })}
                </TagPill>
              ),
            },
          ]}
        />
      </div>
    </section>
  );
}
