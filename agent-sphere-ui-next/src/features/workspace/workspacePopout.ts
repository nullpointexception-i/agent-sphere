export interface WorkspacePopoutTarget {
  kind: string;
  title: string;
  payload?: Record<string, unknown>;
  bounds?: {
    width: number;
    height: number;
  };
}

const POPOUT_STORAGE_PREFIX = 'agent-sphere-ui-next:popout:';

function createPopoutToken(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    }
  } catch {
    // Fall through to the timestamp fallback.
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function readWorkspacePopoutTarget(
  token: string,
): WorkspacePopoutTarget | null {
  if (typeof window === 'undefined' || !token) return null;
  try {
    const raw = window.localStorage.getItem(`${POPOUT_STORAGE_PREFIX}${token}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as WorkspacePopoutTarget;
  } catch {
    return null;
  }
}

export function buildWorkspacePopoutUrl(target: WorkspacePopoutTarget): string {
  const token = createPopoutToken();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${POPOUT_STORAGE_PREFIX}${token}`,
        JSON.stringify(target),
      );
    } catch {
      // Fall back to the legacy query URL when storage is unavailable.
      const params = new URLSearchParams();
      params.set('kind', target.kind);
      params.set('title', target.title || '');
      params.set('payload', JSON.stringify(target.payload ?? {}));
      return `/popout?${params.toString()}`;
    }
  }
  return `/popout/${token}`;
}

export function openWorkspacePopout(
  target: WorkspacePopoutTarget,
): Window | null {
  if (typeof window === 'undefined') return null;
  const url = buildWorkspacePopoutUrl(target);
  const screenInfo = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  const screenWidth = Number(screenInfo?.availWidth) || 1440;
  const screenHeight = Number(screenInfo?.availHeight) || 900;
  const availLeft = Number(screenInfo?.availLeft) || 0;
  const availTop = Number(screenInfo?.availTop) || 0;
  const width = Math.max(
    640,
    Math.min(Math.round(screenWidth * 0.9), Math.max(640, screenWidth)),
  );
  const height = Math.max(
    480,
    Math.min(Math.round(screenHeight * 0.9), Math.max(480, screenHeight)),
  );
  const left = Math.max(
    availLeft,
    Math.round(availLeft + (screenWidth - width) / 2),
  );
  const top = Math.max(
    availTop,
    Math.round(availTop + (screenHeight - height) / 2),
  );
  const features = [
    'popup=yes',
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    'resizable=yes',
    'scrollbars=yes',
    'location=no',
    'menubar=no',
    'toolbar=no',
    'status=no',
    'directories=no',
  ].join(',');
  const name = `agentsphere-popout-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const opened = window.open(url, name, features);
  if (opened) {
    try {
      opened.focus();
    } catch {
      // Focus can be denied by the browser.
    }
  }
  return opened;
}
