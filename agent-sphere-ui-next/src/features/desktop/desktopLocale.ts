import type { AppLocale } from '@/constants/locale';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { getDesktopLocale, isDesktop } from '@/utils/runtimeEnv';

/** Initial desktop UI locale resolved by the main process from settings + system locale. */
export function resolveInitialDesktopLocale(): AppLocale | null {
  return getDesktopLocale();
}

/**
 * Persists a manual language choice so Electron chrome (tray, native menus)
 * follows the web UI. No-op outside the desktop client.
 */
export async function persistDesktopLocale(locale: AppLocale): Promise<void> {
  if (!isDesktop()) return;
  const bridge = getDesktopBridge();
  if (!bridge?.settings?.update) return;
  await bridge.settings.update({ language: locale });
}
