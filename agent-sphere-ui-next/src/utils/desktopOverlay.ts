import { useSyncExternalStore } from 'react';

export const DESKTOP_OVERLAY_SOURCE = {
  IMAGE_LIGHTBOX: 'image-lightbox',
  SESSION_LIST_PANEL: 'session-list-panel',
} as const;

const activeOverlaySources = new Set<string>();
const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) listener();
}

export function setDesktopOverlayOcclusion(
  source: string,
  active: boolean,
): void {
  if (active) {
    if (activeOverlaySources.has(source)) return;
    activeOverlaySources.add(source);
  } else if (!activeOverlaySources.delete(source)) {
    return;
  }
  emitChange();
}

export function hasDesktopOverlayOcclusion(): boolean {
  return activeOverlaySources.size > 0;
}

function subscribeDesktopOverlayOcclusion(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDesktopOverlayOcclusion(): boolean {
  return useSyncExternalStore(
    subscribeDesktopOverlayOcclusion,
    hasDesktopOverlayOcclusion,
    () => false,
  );
}
