import { getApiBase } from '@/utils/runtimeEnv';

/**
 * Shared API base for every hand-written service client.
 * Web builds use a relative `/api/v1`; the desktop build injects an absolute
 * server origin through `window.__AS_RUNTIME__`.
 */
export const API_BASE = getApiBase();
export const AUTH_STORAGE_KEY = 'agent-user';
export const AUTH_HEADER = 'Authorization';
export const BEARER_PREFIX = 'Bearer ';
export const JSON_HEADERS = {
  Accept: 'application/json',
};
