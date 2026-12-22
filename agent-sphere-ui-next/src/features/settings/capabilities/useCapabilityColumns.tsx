import { ToolOutlined, WifiOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Switch, type TableProps } from 'antd';
import { useMemo } from 'react';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import {
  ACCESS_MODE_LABEL_KEYS,
  APPROVAL_SCOPE_LABEL_KEYS,
  CAPABILITY_STATUS,
  CAPABILITY_TYPE,
  type CapabilityType,
  COMMON_STATUS,
  SECURITY_LEVEL,
  SECURITY_LEVEL_LABEL_KEYS,
} from '@/constants/status';
import { CapabilityPublishBadges } from './CapabilityPublishBadges';
import {
  CAPABILITY_TABLE_COLUMN_WIDTHS,
  ENGLISH_LOCALE,
} from './capabilities.constants';
import {
  type CapabilityRecord,
  getCapabilityPublishMeta,
  isCapabilityEnabled,
  supportsAutoUpdateToggle,
  supportsMcpTools,
  supportsPublish,
  supportsStatusToggle,
} from './model';

export interface CapabilityColumnCallbacks {
  onTest: (record: CapabilityRecord) => void;
  onOpenTools: (record: CapabilityRecord) => void;
  onToggleStatus: (record: CapabilityRecord) => void;
  onToggleAutoUpdate: (record: CapabilityRecord, enabled: boolean) => void;
  onPublish: (record: CapabilityRecord) => void;
  onWithdraw: (record: CapabilityRecord) => void;
  onEdit: (record: CapabilityRecord) => void;
  onDelete: (record: CapabilityRecord) => void;
}

export interface CapabilityColumnsParams extends CapabilityColumnCallbacks {
  type: CapabilityType;
  canUpdate: boolean;
  canDelete: boolean;
  canTestMcp: boolean;
  canPublish: boolean;
  testingMcpId: number | null;
  togglingAutoUpdateId: number | null;
}

function statusTone(status?: string): TagTone {
  return status === CAPABILITY_STATUS.ENABLED ||
    status === COMMON_STATUS.ACTIVE
    ? 'green'
    : 'default';
}

export function useCapabilityColumns({
  type,
  canUpdate,
  canDelete,
  canTestMcp,
  canPublish,
  testingMcpId,
  togglingAutoUpdateId,
  onTest,
  onOpenTools,
  onToggleStatus,
  onToggleAutoUpdate,
  onPublish,
  onWithdraw,
  onEdit,
  onDelete,
}: CapabilityColumnsParams): TableProps<CapabilityRecord>['columns'] {
  const intl = useIntl();

  return useMemo(() => {
    if (type === CAPABILITY_TYPE.BUILTIN) {
      return [
        {
          title: intl.formatMessage({ id: 'common.name' }),
          dataIndex: 'name',
          width: CAPABILITY_TABLE_COLUMN_WIDTHS.name,
          render: (_: string, record: CapabilityRecord) => {
            const primaryName =
              intl.locale === ENGLISH_LOCALE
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
          width: CAPABILITY_TABLE_COLUMN_WIDTHS.accessMode,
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
          width: CAPABILITY_TABLE_COLUMN_WIDTHS.securityLevel,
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
          width: CAPABILITY_TABLE_COLUMN_WIDTHS.approvalScope,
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
        width: CAPABILITY_TABLE_COLUMN_WIDTHS.name,
        render: (value: string, record: CapabilityRecord) => {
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
        width: CAPABILITY_TABLE_COLUMN_WIDTHS.status,
        render: (value: string, record: CapabilityRecord) => (
          <div className="inline-actions capability-status-cell">
            <TagPill tone={statusTone(value)}>
              {intl.formatMessage({
                id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
              })}
            </TagPill>
            <CapabilityPublishBadges type={type} record={record} />
          </div>
        ),
      },
      {
        title: intl.formatMessage({ id: 'common.autoUpdate' }),
        dataIndex: 'autoUpdate',
        width: CAPABILITY_TABLE_COLUMN_WIDTHS.autoUpdate,
        render: (_: unknown, record: CapabilityRecord) => {
          const meta = getCapabilityPublishMeta(type, record);
          if (!meta.isInstalledCopy) {
            return <span className="faint">-</span>;
          }
          if (!supportsAutoUpdateToggle(type)) {
            return (
              <TagPill tone={meta.autoUpdate ? 'green' : 'default'}>
                {intl.formatMessage({
                  id: meta.autoUpdate
                    ? 'status.value.ENABLED'
                    : 'status.value.DISABLED',
                })}
              </TagPill>
            );
          }
          return (
            <Switch
              size="small"
              checked={meta.autoUpdate}
              disabled={!canUpdate}
              loading={togglingAutoUpdateId === Number(record.id)}
              onChange={(checked) => onToggleAutoUpdate(record, checked)}
            />
          );
        },
      },
      ...(type === CAPABILITY_TYPE.MCP || type === CAPABILITY_TYPE.CLI
        ? [
            {
              title: intl.formatMessage({ id: 'capabilities.accessMode' }),
              dataIndex: 'accessMode',
              width: CAPABILITY_TABLE_COLUMN_WIDTHS.accessMode,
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
        width: CAPABILITY_TABLE_COLUMN_WIDTHS.actions,
        render: (_: unknown, record: CapabilityRecord) => {
          const meta = getCapabilityPublishMeta(type, record);
          return (
            <div className="table-actions">
              {supportsMcpTools(type) && canTestMcp ? (
                <>
                  <Button
                    size="small"
                    icon={<WifiOutlined />}
                    loading={testingMcpId === Number(record.id)}
                    disabled={
                      testingMcpId != null &&
                      testingMcpId !== Number(record.id)
                    }
                    onClick={() => onTest(record)}
                  >
                    {intl.formatMessage({ id: 'common.test' })}
                  </Button>
                  <Button
                    size="small"
                    icon={<ToolOutlined />}
                    onClick={() => onOpenTools(record)}
                  >
                    {intl.formatMessage({ id: 'capabilities.tools' })}
                  </Button>
                </>
              ) : null}
              {supportsStatusToggle(type) && canUpdate ? (
                <Button
                  size="small"
                  onClick={() => onToggleStatus(record)}
                >
                  {intl.formatMessage({
                    id: isCapabilityEnabled(record.status)
                      ? 'capabilities.disable'
                      : 'capabilities.enable',
                  })}
                </Button>
              ) : null}
              {supportsPublish(type) && canPublish ? (
                <Button size="small" onClick={() => onPublish(record)}>
                  {intl.formatMessage({
                    id: meta.isPublishedByMe
                      ? 'capabilities.republish'
                      : 'common.publish',
                  })}
                </Button>
              ) : null}
              {meta.isPublishedByMe && canPublish ? (
                <Button
                  size="small"
                  danger
                  onClick={() => onWithdraw(record)}
                >
                  {intl.formatMessage({ id: 'capabilities.withdraw' })}
                </Button>
              ) : null}
              {canUpdate ? (
                <Button size="small" onClick={() => onEdit(record)}>
                  {intl.formatMessage({ id: 'common.edit' })}
                </Button>
              ) : null}
              {canDelete ? (
                <Button size="small" danger onClick={() => onDelete(record)}>
                  {intl.formatMessage({ id: 'common.delete' })}
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ];
  }, [
    type,
    canUpdate,
    canDelete,
    canTestMcp,
    canPublish,
    testingMcpId,
    togglingAutoUpdateId,
    intl,
    onTest,
    onOpenTools,
    onToggleStatus,
    onToggleAutoUpdate,
    onPublish,
    onWithdraw,
    onEdit,
    onDelete,
  ]);
}
