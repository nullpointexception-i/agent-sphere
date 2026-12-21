import { AUTH_HEADER, BEARER_PREFIX, JSON_HEADERS } from '@/constants/api';
import { resolveApiUrl } from '@/utils/runtimeEnv';
import { getToken } from './auth';

type QueryValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryValue>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  data?: unknown;
  params?: object;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  responseType?: 'json' | 'blob';
  signal?: AbortSignal;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, message: string, payload: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function buildUrl(url: string, params?: object): string {
  if (!params) return url;
  const search = new URLSearchParams();
  Object.entries(params as QueryParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  if (!query) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

function resolveErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const body = payload as Record<string, unknown>;
    const candidate =
      body.message ??
      body.error ??
      body.detail ??
      body.msg ??
      body.userTip ??
      body.errorMessage;
    if (typeof candidate === 'string' && candidate) return candidate;
  }
  if (typeof payload === 'string' && payload) return payload;
  return `Request failed (${status})`;
}

export async function request<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const token = options.skipAuth ? null : getToken();
  const headers: Record<string, string> = {
    ...JSON_HEADERS,
    ...(options.headers || {}),
  };
  if (token) headers[AUTH_HEADER] = `${BEARER_PREFIX}${token}`;
  let body: BodyInit | undefined;
  if (options.data instanceof FormData) {
    body = options.data;
  } else if (options.data !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.data);
  }
  const response = await fetch(
    resolveApiUrl(buildUrl(url, options.params)),
    {
      method: options.method || 'GET',
      headers,
      body,
      cache: 'no-store',
      signal: options.signal,
    },
  );
  if (response.ok && options.responseType === 'blob') {
    return (await response.blob()) as T;
  }
  const contentType = response.headers.get('content-type') || '';
  let parsed: unknown = null;
  if (response.status !== 204) {
    if (contentType.includes('application/json')) {
      parsed = await response.json().catch(() => null);
    } else {
      parsed = await response.text().catch(() => '');
    }
  }
  if (!response.ok) {
    if (response.status === 401 && !options.skipAuth) {
      unauthorizedListeners.forEach((listener) => listener());
    }
    throw new ApiError(response.status, resolveErrorMessage(parsed, response.status), parsed);
  }
  if (parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data !== undefined) {
    return (parsed as { data: T }).data;
  }
  return parsed as T;
}

export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
