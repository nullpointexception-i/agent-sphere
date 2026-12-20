import { UI_STORAGE_KEYS } from '@/constants/ui';

export interface OpenSessionTab {
  id: number;
  title: string;
  agentInstanceId: number;
}

function getSessionStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function readStoredSessionTabs(): OpenSessionTab[] {
  const storage = getSessionStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(UI_STORAGE_KEYS.OPEN_SESSION_TABS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const tabs: OpenSessionTab[] = [];
    for (const item of parsed) {
      const id = Number(item?.id);
      const agentInstanceId = Number(item?.agentInstanceId);
      if (
        !Number.isFinite(id) ||
        id <= 0 ||
        !Number.isFinite(agentInstanceId) ||
        agentInstanceId <= 0 ||
        seen.has(id)
      ) {
        continue;
      }
      seen.add(id);
      tabs.push({
        id,
        title: typeof item?.title === 'string' ? item.title : '',
        agentInstanceId,
      });
    }
    return tabs;
  } catch {
    return [];
  }
}

export function writeStoredSessionTabs(tabs: OpenSessionTab[]): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    if (!tabs.length) {
      storage.removeItem(UI_STORAGE_KEYS.OPEN_SESSION_TABS);
    } else {
      storage.setItem(UI_STORAGE_KEYS.OPEN_SESSION_TABS, JSON.stringify(tabs));
    }
  } catch {
    // Ignore unavailable storage.
  }
}

export function readStoredActiveSessionMap(): Record<string, number> {
  const storage = getSessionStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(UI_STORAGE_KEYS.ACTIVE_SESSION_BY_INSTANCE);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const sessionId = Number(value);
      if (key && Number.isFinite(sessionId) && sessionId > 0) {
        result[key] = sessionId;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function writeStoredActiveSessionMap(map: Record<string, number>): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    if (!Object.keys(map).length) {
      storage.removeItem(UI_STORAGE_KEYS.ACTIVE_SESSION_BY_INSTANCE);
    } else {
      storage.setItem(
        UI_STORAGE_KEYS.ACTIVE_SESSION_BY_INSTANCE,
        JSON.stringify(map),
      );
    }
  } catch {
    // Ignore unavailable storage.
  }
}
