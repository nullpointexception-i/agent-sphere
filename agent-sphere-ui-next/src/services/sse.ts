import { TIMING } from '@/constants/timing';
import { resolveApiUrl } from '@/utils/runtimeEnv';

export interface SseCallbacks {
  onOpen?: () => void;
  onEvent?: (eventType: string, payload: string) => void;
  onError?: (error: Error) => void;
}

export async function connectSse(
  url: string,
  token: string,
  callbacks: SseCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) return;
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const connectTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMING.SSE_CONNECT_TIMEOUT_MS);
  try {
    const response = await fetch(resolveApiUrl(url), {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      callbacks.onError?.(new Error(`SSE connection failed: ${response.status}`));
      return;
    }
    clearTimeout(connectTimer);
    const reader = response.body?.getReader();
    if (!reader) {
      callbacks.onError?.(new Error('ReadableStream not supported'));
      return;
    }
    callbacks.onOpen?.();
    const decoder = new TextDecoder();
    let buffer = '';
    let lastPing = Date.now();
    const watchdog = setInterval(() => {
      if (Date.now() - lastPing > TIMING.SSE_IDLE_TIMEOUT_MS) {
        callbacks.onError?.(new Error('SSE timeout'));
        clearInterval(watchdog);
        void reader.cancel();
      }
    }, TIMING.SSE_WATCHDOG_TICK_MS);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          callbacks.onError?.(new Error('SSE stream ended'));
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        lastPing = Date.now();
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          const trimmed = part.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          let eventType = 'message';
          const dataLines: string[] = [];
          for (const line of trimmed.split('\n')) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim() || 'message';
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length > 0) {
            callbacks.onEvent?.(eventType, dataLines.join('\n'));
          }
        }
      }
    } finally {
      clearInterval(watchdog);
    }
  } catch (error) {
    if (timedOut) {
      callbacks.onError?.(new Error('SSE connect timeout'));
      return;
    }
    if (error instanceof DOMException && error.name === 'AbortError') return;
    callbacks.onError?.(error as Error);
  } finally {
    clearTimeout(connectTimer);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }
}
