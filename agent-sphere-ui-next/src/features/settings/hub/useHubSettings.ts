import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { HUB_KIND, type HubKind } from '@/constants/status';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { toErrorMessage } from '@/services/http';
import {
  fetchHubPage,
  followHubEntry,
  installHubEntry,
  unfollowHubEntry,
} from './hubApi';
import {
  HUB_ACTION,
  HUB_MESSAGE_KEYS,
  HUB_PAGE_SIZE,
  HUB_SCOPE_FILTER_ALL,
  type HubScopeFilter,
} from './hub.constants';
import {
  buildHubQueryParams,
  canInstallHubEntry,
  isHubPublisherOwned,
} from './hubModel';
import type { HubEntry, HubPendingAction } from './hub.types';

const EMPTY_ROWS: HubEntry[] = [];

export function useHubSettings() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [kind, setKind] = useState<HubKind>(HUB_KIND.MCP);
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');
  const [scopeFilter, setScopeFilter] = useState<HubScopeFilter>(
    HUB_SCOPE_FILTER_ALL,
  );
  const [autoUpdate, setAutoUpdate] = useState(false);
  const [pendingAction, setPendingAction] = useState<HubPendingAction | null>(
    null,
  );

  const hubQuery = useQuery({
    queryKey: settingsQueryKeys.hub(tenantId, kind, page, keyword, scopeFilter),
    queryFn: () =>
      fetchHubPage(
        kind,
        buildHubQueryParams({
          page,
          size: HUB_PAGE_SIZE,
          keyword,
          scopeFilter,
        }),
      ),
  });

  const invalidateHub = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.hubPrefix(tenantId, kind),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.capabilitiesPrefix(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: instanceQueryKeys.all(tenantId),
    });
  }, [kind, queryClient, tenantId]);

  const runAction = useCallback(
    async (
      action: HubPendingAction,
      execute: () => Promise<unknown>,
      successKey: string,
    ) => {
      setPendingAction(action);
      try {
        await execute();
        message.success(intl.formatMessage({ id: successKey }));
        invalidateHub();
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: HUB_MESSAGE_KEYS.ACTION_FAILED }),
          ),
        );
      } finally {
        setPendingAction(null);
      }
    },
    [invalidateHub, intl, message],
  );

  const toggleFollow = useCallback(
    (record: HubEntry) => {
      const followed = Boolean(record.followed);
      void runAction(
        { type: HUB_ACTION.FOLLOW, id: record.id },
        () =>
          followed
            ? unfollowHubEntry(kind, record.id)
            : followHubEntry(kind, record.id),
        followed
          ? HUB_MESSAGE_KEYS.UNFOLLOW_SUCCESS
          : HUB_MESSAGE_KEYS.FOLLOW_SUCCESS,
      );
    },
    [kind, runAction],
  );

  const install = useCallback(
    (record: HubEntry) => {
      if (isHubPublisherOwned(record)) {
        message.warning(
          intl.formatMessage({ id: HUB_MESSAGE_KEYS.CANNOT_INSTALL_OWN }),
        );
        return;
      }
      if (!canInstallHubEntry(kind, record)) return;
      void runAction(
        { type: HUB_ACTION.INSTALL, id: record.id },
        () => installHubEntry(kind, record.id, autoUpdate),
        HUB_MESSAGE_KEYS.INSTALL_SUCCESS,
      );
    },
    [autoUpdate, intl, kind, message, runAction],
  );

  const selectKind = useCallback((nextKind: HubKind) => {
    setKind(nextKind);
    setPage(PAGINATION.DEFAULT_PAGE);
    setKeyword('');
  }, []);

  const changeScopeFilter = useCallback((nextFilter: HubScopeFilter) => {
    setScopeFilter(nextFilter);
    setPage(PAGINATION.DEFAULT_PAGE);
  }, []);

  const search = useCallback((value: string) => {
    setKeyword(value.trim());
    setPage(PAGINATION.DEFAULT_PAGE);
  }, []);

  const changePage = useCallback((nextPage: number) => {
    setPage(nextPage);
  }, []);

  const retry = useCallback(() => {
    void hubQuery.refetch();
  }, [hubQuery]);

  return {
    kind,
    page,
    pageSize: HUB_PAGE_SIZE,
    keyword,
    scopeFilter,
    autoUpdate,
    rows: hubQuery.data?.records ?? EMPTY_ROWS,
    total: hubQuery.data?.total ?? 0,
    isLoading: hubQuery.isLoading,
    isError: hubQuery.isError,
    error: hubQuery.error,
    pendingAction,
    selectKind,
    changeScopeFilter,
    search,
    setAutoUpdate,
    changePage,
    toggleFollow,
    install,
    retry,
  };
}
