import type { ObsTab } from '@/features/chat/components/ObservabilityDock';

export interface SessionObservabilityState {
  tabs: ObsTab[];
  active: ObsTab;
}

const STORAGE_PREFIX = 'agent-sphere-ui-next:session-observability:';
const OBS_TAB_KEYS: readonly ObsTab[] = [
  'context',
  'tools',
  'usage',
  'auth',
  'documents',
  'runs',
];

const EMPTY_OBSERVABILITY: SessionObservabilityState = {
  tabs: [],
  active: 'usage',
};

function isObsTab(value: unknown): value is ObsTab {
  return (
    typeof value === 'string' &&
    OBS_TAB_KEYS.includes(value as ObsTab)
  );
}

function storageKey(sessionId: number): string {
  return `${STORAGE_PREFIX}${sessionId}`;
}

export function readSessionObservability(
  sessionId?: number | null,
): SessionObservabilityState {
  if (sessionId == null || !Number.isFinite(Number(sessionId))) {
    return EMPTY_OBSERVABILITY;
  }
  try {
    const raw = window.localStorage.getItem(
      storageKey(Number(sessionId)),
    );
    if (!raw) return EMPTY_OBSERVABILITY;
    const parsed = JSON.parse(raw) as {
      tabs?: unknown;
      active?: unknown;
    };
    const tabs = Array.isArray(parsed.tabs)
      ? Array.from(
          new Set(parsed.tabs.filter(isObsTab)),
        )
      : [];
    const active = isObsTab(parsed.active)
      ? parsed.active
      : tabs[tabs.length - 1] || 'usage';
    return { tabs, active };
  } catch {
    return EMPTY_OBSERVABILITY;
  }
}

export function writeSessionObservability(
  sessionId: number | null | undefined,
  state: SessionObservabilityState,
): void {
  if (sessionId == null || !Number.isFinite(Number(sessionId))) return;
  try {
    const tabs = Array.from(new Set(state.tabs.filter(isObsTab)));
    const active = isObsTab(state.active)
      ? state.active
      : tabs[tabs.length - 1] || 'usage';
    window.localStorage.setItem(
      storageKey(Number(sessionId)),
      JSON.stringify({ tabs, active }),
    );
  } catch {
    // Persisting panel layout is best-effort only.
  }
}
