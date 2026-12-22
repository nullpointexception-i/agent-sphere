import { BrowserWindow, screen, shell } from 'electron';
import { paths } from '../config/paths';
import { APP_HOST, APP_SCHEME } from '../protocol/appProtocol';

const WINDOW_CHROME_COLOR = '#f1f4f9';
const WINDOW_SYMBOL_COLOR = '#1d2a45';
const WINDOW_TITLE_BAR_HEIGHT = 38;
const MAC_TRAFFIC_LIGHT_POSITION = { x: 14, y: 12 };
const DEFAULT_WINDOW_WIDTH = 1680;
const DEFAULT_WINDOW_HEIGHT = 1000;
const WINDOW_WORK_AREA_MARGIN = 48;
const MIN_WINDOW_WIDTH = 1024;
const MIN_WINDOW_HEIGHT = 700;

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

function platformTitleBarOptions(isMac: boolean): Electron.BrowserWindowConstructorOptions {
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

export function createMainWindow(initialPath = '/index.html'): BrowserWindow {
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

  const devUrl = process.env.AS_DEV_URL;
  if (devUrl) {
    void window.loadURL(`${devUrl.replace(/\/+$/, '')}${initialPath}`);
  } else {
    void window.loadURL(`${APP_SCHEME}://${APP_HOST}${initialPath}`);
  }

  const isTrustedRendererUrl = (url?: string | null): boolean => {
    if (!url) return false;
    try {
      const parsed = new URL(url);
      if (parsed.protocol === `${APP_SCHEME}:` && parsed.hostname === APP_HOST) {
        return true;
      }
      if (devUrl) {
        const dev = new URL(devUrl);
        return parsed.origin === dev.origin;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Allow the trusted console renderer to use the sanitized clipboard write
  // permission; all other web permissions stay denied by default.
  const rendererSession = window.webContents.session;
  rendererSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    if (permission !== 'clipboard-sanitized-write') return false;
    return isTrustedRendererUrl(requestingOrigin) || isTrustedRendererUrl(webContents?.getURL());
  });
  rendererSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write' && isTrustedRendererUrl(webContents.getURL()));
  });

  const isAllowed = (url: string): boolean => {
    return isTrustedRendererUrl(url);
  };

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowed(url)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
    }
  });

  return window;
}
