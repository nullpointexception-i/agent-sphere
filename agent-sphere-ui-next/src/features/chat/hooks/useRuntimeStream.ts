import { useEffect, useRef, useState } from 'react';
import { API_PATHS } from '@/constants/endpoints';
import { SSE_STATUS } from '@/constants/status';
import { TIMING } from '@/constants/timing';
import { useAuth } from '@/contexts/AuthContext';
import { parseRuntimeEnvelope } from '@/models/chatStream';
import { getToken } from '@/services/auth';
import { connectSse } from '@/services/sse';

export interface RuntimeEventPayload {
  eventType?: string;
  type?: string;
  data?: Record<string, any>;
  [key: string]: any;
}

interface StreamHandlers {
  onOpen?: (reconnected: boolean) => void;
  onEvent?: (
    eventType: string,
    data: Record<string, any>,
    envelope: RuntimeEventPayload,
  ) => void;
  onDisconnected?: () => void;
}

export function useRuntimeStream(
  sessionId: number | undefined,
  handlers: StreamHandlers,
) {
  const { tenantEpoch } = useAuth();
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const [status, setStatus] = useState<string>(SSE_STATUS.CONNECTING);

  useEffect(() => {
    if (!sessionId) {
      setStatus(SSE_STATUS.CONNECTING);
      return;
    }
    let stopped = false;
    let retry = 0;
    let openedOnce = false;
    let reconnectTimer: number | undefined;
    let controller = new AbortController();
    setStatus(SSE_STATUS.CONNECTING);

    const scheduleReconnect = () => {
      if (stopped) return;
      setStatus(SSE_STATUS.RECONNECTING);
      handlersRef.current.onDisconnected?.();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      const delay = Math.min(
        TIMING.SSE_RECONNECT_MAX_MS,
        TIMING.SSE_RETRY_BASE_MS * 2 ** retry,
      );
      retry += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        void run();
      }, delay);
    };

    const run = async () => {
      if (stopped) return;
      const token = getToken();
      if (!token) return;
      controller = new AbortController();
      setStatus(retry > 0 ? SSE_STATUS.RECONNECTING : SSE_STATUS.CONNECTING);
      try {
        await connectSse(
          API_PATHS.RUNTIME_STREAM(sessionId),
          token,
          {
            onOpen: () => {
              if (stopped) return;
              const reconnected = openedOnce;
              openedOnce = true;
              retry = 0;
              setStatus(SSE_STATUS.OPEN);
              handlersRef.current.onOpen?.(reconnected);
            },
            onEvent: (eventType, payload) => {
              if (stopped) return;
              const envelope = parseRuntimeEnvelope(payload, eventType);
              const resolvedType = String(
                envelope.eventType || envelope.type || eventType || '',
              );
              const data = (envelope.data || {}) as Record<string, any>;
              handlersRef.current.onEvent?.(resolvedType, data, envelope);
            },
            onError: () => {},
          },
          controller.signal,
        );
      } finally {
        if (!stopped) scheduleReconnect();
      }
    };

    void run();
    return () => {
      stopped = true;
      controller.abort();
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
    };
  }, [sessionId, tenantEpoch]);

  return status;
}
