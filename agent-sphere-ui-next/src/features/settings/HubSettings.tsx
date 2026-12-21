import { useIntl } from '@umijs/max';
import { Alert, Button } from 'antd';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { toErrorMessage } from '@/services/http';
import { HUB_MESSAGE_KEYS } from './hub/hub.constants';
import { getHubEmptyKey } from './hub/hubModel';
import { HubTable } from './hub/HubTable';
import { HubToolbar } from './hub/HubToolbar';
import { useHubSettings } from './hub/useHubSettings';

export function HubSettings() {
  const intl = useIntl();
  const hub = useHubSettings();
  const emptyKey = getHubEmptyKey(hub.kind, hub.keyword);

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.hub' })}</h3>
        <p>{intl.formatMessage({ id: 'hub.description' })}</p>
        <HubToolbar
          kind={hub.kind}
          scopeFilter={hub.scopeFilter}
          autoUpdate={hub.autoUpdate}
          onKindChange={hub.selectKind}
          onScopeFilterChange={hub.changeScopeFilter}
          onAutoUpdateChange={hub.setAutoUpdate}
          onSearch={hub.search}
        />
      </div>
      {hub.isError ? (
        <Alert
          type="error"
          showIcon
          message={intl.formatMessage({ id: HUB_MESSAGE_KEYS.LOAD_FAILED })}
          description={toErrorMessage(hub.error, '') || undefined}
          action={
            <Button size="small" onClick={hub.retry}>
              {intl.formatMessage({ id: 'common.retry' })}
            </Button>
          }
        />
      ) : null}
      {!(hub.isError && hub.rows.length === 0) ? (
        <HubTable
          kind={hub.kind}
          rows={hub.rows}
          loading={hub.isLoading}
          emptyKey={emptyKey}
          pendingAction={hub.pendingAction}
          onToggleFollow={hub.toggleFollow}
          onInstall={hub.install}
        />
      ) : null}
      <BackendPagination
        page={hub.page}
        pageSize={hub.pageSize}
        total={hub.total}
        onChange={hub.changePage}
      />
    </>
  );
}
