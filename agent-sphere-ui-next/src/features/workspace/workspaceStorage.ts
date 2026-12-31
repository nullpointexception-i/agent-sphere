import type { WorkspaceViewport } from './types';
import {
  parsePersistedWorkspaceState,
  serializeWorkspaceState,
  type WorkspaceState,
} from './workspaceModel';

export type WorkspaceStorageKind = 'local' | 'session';

function safeGetStorage(kind: WorkspaceStorageKind): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const storage =
      kind === 'local' ? window.localStorage : window.sessionStorage;
    const probeKey = '__agent-sphere-workspace-probe__';
    storage.setItem(probeKey, '1');
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return undefined;
  }
}

export function resolveWorkspaceStorage(
  preferred: WorkspaceStorageKind = 'local',
): Storage | undefined {
  const primary = safeGetStorage(preferred);
  if (primary) return primary;
  return safeGetStorage(preferred === 'local' ? 'session' : 'local');
}

export function loadWorkspaceState(
  storage: Storage | undefined,
  key: string,
  viewport?: Partial<WorkspaceViewport>,
): WorkspaceState | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(key);
    return parsePersistedWorkspaceState(raw, viewport);
  } catch {
    return undefined;
  }
}

export function saveWorkspaceState(
  storage: Storage | undefined,
  key: string,
  state: WorkspaceState,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, serializeWorkspaceState(state));
    return true;
  } catch {
    return false;
  }
}
