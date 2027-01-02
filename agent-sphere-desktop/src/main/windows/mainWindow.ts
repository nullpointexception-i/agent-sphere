import { BrowserWindow, screen, shell } from 'electron';
import { paths } from '../config/paths';

const WINDOW_CHROME_COLOR = '#f1f4f9';
const WINDOW_SYMBOL_COLOR = '#1d2a45';
const WINDOW_TITLE_BAR_HEIGHT = 48;
const MAC_TRAFFIC_LIGHT_POSITION = { x: 14, y: 17 };
const DEFAULT_WINDOW_WIDTH = 1680;
const DEFAULT_WINDOW_HEIGHT = 1000;
const WINDOW_WORK_AREA_MARGIN = 48;
const MIN_WINDOW_WIDTH = 1024;
const MIN_WINDOW_HEIGHT = 700;

export interface MainWindowOptions {
  isTrustedWebUrl: (url?: string | null) => boolean;
  isFallbackUrl: (url?: string | null) => boolean;
}

export function resolveInitialWindowSize(workArea: {
  width: number;
  height: number;
}): { width: number; height: number } {
  const maxWidth = Math.max(1, workArea.width - WINDOW_WORK_AREA_MARGIN);
  const maxHeight = Math.max(1, workArea.height - WINDOW_WORK_AREA_MARGIN);
  return {
    width: Math.max(
      MIN_WINDOW_WIDTH,
      Math.min(DEFAULT_WINDOW_WIDTH, maxWidth),
    ),
    height: Math.max(
      MIN_WINDOW_HEIGHT,
      Math.min(DEFAULT_WINDOW_HEIGHT, maxHeight),
    ),
  };
}

function platformTitleBarOptions(
  isMac: boolean,
): Electron.BrowserWindowConstructorOptions {
  if (isMac) {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: MAC_TRAFFIC_LIGHT_POSITION,
    };
  }
  return {
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: WINDOW_CHROME_COLOR,
      symbolColor: WINDOW_SYMBOL_COLOR,
      height: WINDOW_TITLE_BAR_HEIGHT,
    },
  };
}

function isPopoutPath(pathname: string): boolean {
  return pathname === '/popout' || pathname.startsWith('/popout/');
}

function configureWindowSecurity(
  window: BrowserWindow,
  options: MainWindowOptions,
): void {
  const isAllowedNavigation = (url?: string | null): boolean =>
    options.isTrustedWebUrl(url) || options.isFallbackUrl(url);

  window.webContents.setWindowOpenHandler(({ url, features }) => {
    let target: URL | null = null;
    try {
      target = new URL(url);
    } catch {
      target = null;
    }
    if (
      target &&
      options.isTrustedWebUrl(url) &&
      isPopoutPath(target.pathname)
    ) {
      const featureMap = new Map<string, string>();
      for (const part of String(features || '').split(',')) {
        const separator = part.indexOf('=');
        if (separator <= 0) continue;
        const key = part.slice(0, separator).trim();
        const value = part.slice(separator + 1).trim();
        if (key && value) featureMap.set(key, value);
      }
      const parsedWidth = Number(featureMap.get('width'));
      const parsedHeight = Number(featureMap.get('height'));
      const parsedLeft = Number(featureMap.get('left'));
      const parsedTop = Number(featureMap.get('top'));
      const width = Math.min(
        2400,
        Math.max(480, Number.isFinite(parsedWidth) ? parsedWidth : 1024),
      );
      const height = Math.min(
        1600,
        Math.max(360, Number.isFinite(parsedHeight) ? parsedHeight : 720),
      );
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width,
          height,
          ...(Number.isFinite(parsedLeft)
            ? { x: Math.round(parsedLeft) }
            : {}),
          ...(Number.isFinite(parsedTop) ? { y: Math.round(parsedTop) } : {}),
          minWidth: 480,
          minHeight: 360,
          show: true,
          autoHideMenuBar: true,
          backgroundColor: WINDOW_CHROME_COLOR,
          ...platformTitleBarOptions(process.platform === 'darwin'),
          icon: paths.resource(process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
          webPreferences: {
            preload: paths.preload(),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: false,
            backgroundThrottling: false,
          },
        },
      };
    }
    if (
      target &&
      (target.protocol === 'https:' || target.protocol === 'http:')
    ) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
    }
  });

  window.webContents.on('did-create-window', (childWindow) => {
    configureWindowSecurity(childWindow, options);
  });
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const initialSize = resolveInitialWindowSize(
    screen.getPrimaryDisplay().workAreaSize,
  );
  const window = new BrowserWindow({
    width: initialSize.width,
    height: initialSize.height,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    center: true,
    show: false,
    icon: paths.resource(iconFile),
    autoHideMenuBar: true,
    backgroundColor: WINDOW_CHROME_COLOR,
    ...platformTitleBarOptions(isMac),
    webPreferences: {
      preload: paths.preload(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  window.webContents.setBackgroundThrottling(false);
  window.once('ready-to-show', () => window.show());

  // Allow the trusted remote console renderer to use the sanitized clipboard
  // write permission; all other web permissions stay denied by default.
  const rendererSession = window.webContents.session;
  rendererSession.setPermissionCheckHandler(
    (webContents, permission, requestingOrigin) => {
      if (permission !== 'clipboard-sanitized-write') return false;
      return (
        options.isTrustedWebUrl(requestingOrigin) ||
        options.isTrustedWebUrl(webContents?.getURL())
      );
    },
  );
  rendererSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      callback(
        permission === 'clipboard-sanitized-write' &&
          options.isTrustedWebUrl(webContents.getURL()),
      );
    },
  );

  configureWindowSecurity(window, options);
  return window;
}
