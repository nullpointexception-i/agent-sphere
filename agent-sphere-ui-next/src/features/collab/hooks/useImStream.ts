import { useEffect, useRef } from 'react';
import { API_PATHS } from '@/constants/endpoints';
import { TIMING } from '@/constants/timing';
import { connectSse } from '@/services/sse';
import { IM_STREAM_IGNORED_EVENTS } from '../constants';

export interface ImStreamHandlers {
  onOpen?: () => void;
  onEvent?: (eventType: string, data: Record<string, any>) => void;
}

export function useImStream(
  token: string | null | undefined,
  handlers: ImStreamHandlers,
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let retry = 0;
    let timer: number | undefined;
    let controller = new AbortController();

    const run = async () => {
      if (stopped) return;
      controller = new AbortController();
      await connectSse(
        API_PATHS.IM_STREAM,
        token,
        {
          onOpen: () => {
            retry = 0;
            handlersRef.current.onOpen?.();
          },
          onEvent: (eventType, payload) => {
            if (IM_STREAM_IGNORED_EVENTS.has(eventType)) return;
            let data: Record<string, any> = {};
            try {
              const parsed = JSON.parse(payload);
              if (parsed && typeof parsed === 'object') data = parsed;
            } catch {
              data = {};
            }
            handlersRef.current.onEvent?.(eventType, data);
          },
          onError: () => {},
        },
        controller.signal,
      );
      if (stopped) return;
      const delay = Math.min(
        TIMING.SSE_RECONNECT_MAX_MS,
        TIMING.SSE_RETRY_BASE_MS * 2 ** retry,
      );
      retry += 1;
      timer = window.setTimeout(() => void run(), delay);
    };

    void run();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [token]);
}
