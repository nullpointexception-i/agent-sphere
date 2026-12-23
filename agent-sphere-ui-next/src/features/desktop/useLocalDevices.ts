import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { TIMING } from '@/constants/timing';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { deviceApi } from '@/services/agentSphere/devices';
import type {
  DesktopBridge,
  DesktopBridgeSettings,
  DesktopBridgeStatus,
} from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';

export function useDeviceInventory() {
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const desktop = isDesktop();
  const summaryQuery = useQuery({
    queryKey: settingsQueryKeys.devicesSummary(tenantId),
    queryFn: ({ signal }) => deviceApi.summary({ signal }),
    refetchInterval: desktop ? TIMING.DEVICE_REFRESH_MS : false,
  });
  const catalogQuery = useQuery({
    queryKey: settingsQueryKeys.deviceCatalog(tenantId),
    queryFn: ({ signal }) => deviceApi.catalog({ signal }),
  });

  const refreshDevices = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.devicesSummary(tenantId),
      }),
      queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.deviceCatalog(tenantId),
      }),
    ]);
  };

  const refreshSummary = async () => {
    await queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.devicesSummary(tenantId),
    });
  };

  return {
    devices: summaryQuery.data ?? [],
    catalog: catalogQuery.data ?? [],
    summaryLoading: summaryQuery.isLoading,
    summaryError: summaryQuery.error,
    catalogLoading: catalogQuery.isLoading,
    catalogError: catalogQuery.error,
    isFetching: summaryQuery.isFetching || catalogQuery.isFetching,
    refreshDevices,
    refreshSummary,
    refetchCatalog: () => catalogQuery.refetch(),
  };
}

export function useDesktopBridgeSettings(bridge?: DesktopBridge) {
  const [settings, setSettings] = useState<DesktopBridgeSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!bridge) {
      setSettings(null);
      setLoading(false);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    bridge.settings
      .get()
      .then((next) => {
        if (active) setSettings(next);
      })
      .catch((nextError) => {
        if (active) setError(nextError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bridge]);

  return { settings, setSettings, loading, error };
}

export function useDesktopRuntimeStatus(bridge?: DesktopBridge) {
  const [runtime, setRuntime] = useState<DesktopBridgeStatus>();

  useEffect(() => {
    if (!bridge) {
      setRuntime(undefined);
      return;
    }
    let active = true;
    void bridge.runtime
      .status()
      .then((next) => {
        if (active) setRuntime(next);
      })
      .catch(() => undefined);
    const off = bridge.events.onRuntime((next) => {
      if (active) setRuntime(next);
    });
    return () => {
      active = false;
      off();
    };
  }, [bridge]);

  return runtime;
}
