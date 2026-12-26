import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TIMING } from '@/constants/timing';
import { useAuth } from '@/contexts/AuthContext';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';
import { ensureDesktopDeviceRegistered } from './desktopRegistration';

export interface DesktopRegistrationContextValue {
  registering: boolean;
  error?: unknown;
  ensureRegistration: () => Promise<void>;
}

const DesktopRegistrationContext =
  createContext<DesktopRegistrationContextValue | null>(null);

const FALLBACK_CONTEXT: DesktopRegistrationContextValue = {
  registering: false,
  ensureRegistration: async () => undefined,
};

export function DesktopRegistrationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const bridge = getDesktopBridge();
  const enabled = isDesktop() && Boolean(bridge);
  const { user, loading, tenantEpoch } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<unknown>();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureRegistration = useCallback(async (): Promise<void> => {
    if (!enabled || !bridge) return;
    if (mountedRef.current) setRegistering(true);
    try {
      const outcome = await ensureDesktopDeviceRegistered(bridge);
      if (mountedRef.current) setError(undefined);
      if (outcome.registered) {
        await queryClient.invalidateQueries({
          queryKey: settingsQueryKeys.devicesSummary(tenantId),
        });
      }
    } catch (reason) {
      if (mountedRef.current) setError(reason);
      throw reason;
    } finally {
      if (mountedRef.current) setRegistering(false);
    }
  }, [bridge, enabled, queryClient, tenantId]);

  useEffect(() => {
    if (!enabled || !bridge || loading) return;
    if (!user?.token) {
      setError(undefined);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;

    const run = async () => {
      try {
        await ensureRegistration();
      } catch {
        if (cancelled) return;
        if (attempts >= TIMING.DESKTOP_REGISTRATION_MAX_RETRIES) return;
        attempts += 1;
        timer = window.setTimeout(
          () => void run(),
          TIMING.DESKTOP_REGISTRATION_RETRY_MS * attempts,
        );
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [
    bridge,
    enabled,
    ensureRegistration,
    loading,
    tenantEpoch,
    user?.id,
    user?.token,
  ]);

  const value = useMemo<DesktopRegistrationContextValue>(
    () => ({ registering, error, ensureRegistration }),
    [ensureRegistration, error, registering],
  );

  return (
    <DesktopRegistrationContext.Provider value={value}>
      {children}
    </DesktopRegistrationContext.Provider>
  );
}

export function useDesktopRegistration(): DesktopRegistrationContextValue {
  return useContext(DesktopRegistrationContext) ?? FALLBACK_CONTEXT;
}
