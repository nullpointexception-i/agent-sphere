import { useIntl } from '@umijs/max';
import { Button, Tooltip, type TableProps } from 'antd';
import { useMemo } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import type { HubKind } from '@/constants/status';
import {
  HUB_ACTION,
  HUB_MESSAGE_KEYS,
  type HubAction,
} from './hub.constants';
import {
  canInstallHubEntry,
  getHubInstalledCopyId,
  getHubScopeDisplay,
  isHubPublisherOwned,
} from './hubModel';
import type { HubEntry, HubPendingAction } from './hub.types';

interface HubTableProps {
  kind: HubKind;
  rows: HubEntry[];
  loading: boolean;
  emptyKey: string;
  pendingAction: HubPendingAction | null;
  onToggleFollow: (record: HubEntry) => void;
  onInstall: (record: HubEntry) => void;
}

function isPendingAction(
  pendingAction: HubPendingAction | null,
  type: HubAction,
  id: number,
): boolean {
  return pendingAction?.type === type && pendingAction.id === id;
}

export function HubTable({
  kind,
  rows,
  loading,
  emptyKey,
  pendingAction,
  onToggleFollow,
  onInstall,
}: HubTableProps) {
  const intl = useIntl();
  const busy = pendingAction !== null;

  const columns: TableProps<HubEntry>['columns'] = useMemo(
    () => [
      {
        title: intl.formatMessage({ id: 'common.name' }),
        dataIndex: 'name',
        width: 280,
        render: (value: string | undefined, record: HubEntry) => (
          <div className="hub-name-cell">
            <div className="hub-name-title">
              <strong title={value || undefined}>{value || '-'}</strong>
              {record.mine ? (
                <TagPill tone="purple">
                  {intl.formatMessage({ id: 'hub.mine' })}
                </TagPill>
              ) : null}
            </div>
            {record.description ? (
              <div
                className="hub-name-desc faint"
                title={record.description || undefined}
              >
                {record.description}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        title: intl.formatMessage({ id: 'hub.publisher' }),
        dataIndex: 'publisherName',
        width: 130,
        render: (value: string | undefined) => value || '-',
      },
      {
        title: intl.formatMessage({ id: 'hub.publishScope' }),
        dataIndex: 'scopeKind',
        width: 130,
        render: (value: string | null | undefined) => {
          const scope = getHubScopeDisplay(value);
          return (
            <TagPill tone={scope.tone}>
              {intl.formatMessage({ id: scope.labelKey })}
            </TagPill>
          );
        },
      },
      {
        title: intl.formatMessage({ id: 'common.version' }),
        dataIndex: 'version',
        width: 80,
        render: (value: number | null | undefined) =>
          value == null
            ? '-'
            : intl.formatMessage(
                { id: 'hub.versionValue' },
                { version: value },
              ),
      },
      {
        title: intl.formatMessage({ id: 'hub.metrics' }),
        width: 150,
        render: (_: unknown, record: HubEntry) => (
          <span className="faint">
            {intl.formatMessage({ id: 'hub.follows' })}{' '}
            {record.followCount ?? 0} ·{' '}
            {intl.formatMessage({ id: 'hub.installs' })}{' '}
            {record.installCount ?? 0}
          </span>
        ),
      },
      {
        title: intl.formatMessage({ id: 'common.actions' }),
        width: 250,
        render: (_: unknown, record: HubEntry) => {
          const followPending = isPendingAction(
            pendingAction,
            HUB_ACTION.FOLLOW,
            record.id,
          );
          const installPending = isPendingAction(
            pendingAction,
            HUB_ACTION.INSTALL,
            record.id,
          );
          const publisherOwned = isHubPublisherOwned(record);
          const installed = getHubInstalledCopyId(kind, record) != null;
          const canInstall = canInstallHubEntry(kind, record);
          return (
            <div className="table-actions">
              <Button
                size="small"
                disabled={busy && !followPending}
                loading={followPending}
                onClick={() => onToggleFollow(record)}
              >
                {intl.formatMessage({
                  id: record.followed ? 'common.unfollow' : 'common.follow',
                })}
              </Button>
              {publisherOwned ? (
                <Tooltip
                  title={intl.formatMessage({
                    id: HUB_MESSAGE_KEYS.CANNOT_INSTALL_OWN,
                  })}
                >
                  <span>
                    <Button size="small" type="primary" disabled>
                      {intl.formatMessage({ id: 'common.install' })}
                    </Button>
                  </span>
                </Tooltip>
              ) : (
                <Button
                  size="small"
                  type="primary"
                  disabled={!canInstall || (busy && !installPending)}
                  loading={installPending}
                  onClick={() => onInstall(record)}
                >
                  {intl.formatMessage({
                    id: installed ? 'hub.installedLocal' : 'common.install',
                  })}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [intl, kind, onInstall, onToggleFollow, pendingAction, busy],
  );

  return (
    <DataTable
      rowKey="id"
      loading={loading}
      dataSource={rows}
      columns={columns}
      locale={{
        emptyText: intl.formatMessage({ id: emptyKey }),
      }}
    />
  );
}
