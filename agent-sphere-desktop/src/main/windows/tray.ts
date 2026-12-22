import { Menu, Tray, app, nativeImage } from 'electron';
import { paths } from '../config/paths';
import { logger } from '../logging/logger';
import type { DesktopSettings, RuntimeStatus } from '../../shared/types';
import {
  getDesktopMessages,
  localizeConnectionKind,
  resolveDesktopLocale,
} from '../i18n/desktopMessages';

export interface TrayController {
  tray: Tray;
  update(status: RuntimeStatus): void;
  refresh(): void;
  destroy(): void;
}

export function createTray(options: {
  getLanguage(): DesktopSettings['language'];
  onOpen(): void;
  onTogglePause(): void;
  onReconnect(): void;
  onOpenLogs(): void;
  onCheckUpdates(): void;
  onQuit(): void;
}): TrayController {
  let image = nativeImage.createFromPath(paths.resource('tray.png'));
  if (image.isEmpty()) {
    logger.warn(`tray icon missing: ${paths.resource('tray.png')}`);
    image = nativeImage.createEmpty();
  }

  const tray = new Tray(image);
  tray.on('click', () => options.onOpen());

  let current: RuntimeStatus | undefined;

  const rebuild = (): void => {
    const locale = resolveDesktopLocale(options.getLanguage(), app.getLocale());
    const messages = getDesktopMessages(locale);
    const trayStrings = messages.tray;
    const state = current?.state ?? 'UNCONFIGURED';
    const statusLabel = trayStrings.status[state] ?? state;
    const version = app.getVersion();
    const tooltip = trayStrings.tooltip(version, statusLabel);
    const deviceLine = current?.deviceOnline
      ? trayStrings.deviceOnline
      : trayStrings.deviceOffline;
    const connectionLine = current?.connectionName
      ? `${localizeConnectionKind(current.connectionKind, locale)} ${
          current.connectionOnline
            ? trayStrings.connectionOnline
            : trayStrings.connectionOffline
        }`
      : trayStrings.noConnection;
    const menu = Menu.buildFromTemplate([
      { label: tooltip, enabled: false },
      { label: deviceLine, enabled: false },
      { label: connectionLine, enabled: false },
      {
        label: trayStrings.runningTasks(current?.runningTasks ?? 0),
        enabled: false,
      },
      { type: 'separator' },
      { label: trayStrings.openWindow, click: options.onOpen },
      { label: trayStrings.reconnect, click: options.onReconnect },
      {
        label:
          state === 'PAUSED'
            ? trayStrings.resumeTaskIntake
            : trayStrings.pauseTaskIntake,
        click: options.onTogglePause,
      },
      { label: trayStrings.openLogFolder, click: options.onOpenLogs },
      { label: trayStrings.checkForUpdates, click: options.onCheckUpdates },
      { type: 'separator' },
      { label: trayStrings.quit, click: options.onQuit },
    ]);
    tray.setContextMenu(menu);
    tray.setToolTip(tooltip);
  };

  rebuild();

  return {
    tray,
    update(status: RuntimeStatus) {
      current = status;
      rebuild();
    },
    refresh() {
      rebuild();
    },
    destroy() {
      tray.destroy();
    },
  };
}
