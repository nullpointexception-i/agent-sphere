import type { DesktopSettings, RuntimeState } from '../../shared/types';

export type DesktopLocale = 'zh-CN' | 'en-US';

export interface TrayStrings {
  tooltip(version: string, status: string): string;
  status: Record<RuntimeState, string>;
  deviceOnline: string;
  deviceOffline: string;
  noConnection: string;
  connectionFallback: string;
  connectionOnline: string;
  connectionOffline: string;
  runningTasks(count: number): string;
  openWindow: string;
  reconnect: string;
  pauseTaskIntake: string;
  resumeTaskIntake: string;
  openLogFolder: string;
  checkForUpdates: string;
  quit: string;
}

export interface BrowserMenuStrings {
  newTab: string;
  openDirectory: string;
}

export interface DesktopMessages {
  tray: TrayStrings;
  browserMenu: BrowserMenuStrings;
}

const CONNECTION_KIND_LABELS: Record<string, { zh: string; en: string }> = {
  OPENCODE: { zh: 'OpenCode', en: 'OpenCode' },
  CODEX: { zh: 'Codex', en: 'Codex' },
};

const MESSAGES: Record<DesktopLocale, DesktopMessages> = {
  'zh-CN': {
    tray: {
      tooltip: (version, status) => `AgentSphere ${version} · ${status}`,
      status: {
        UNCONFIGURED: '未配置',
        CONNECTING: '连接中',
        ONLINE: '在线',
        DEGRADED: '连接不稳定',
        OFFLINE: '离线',
        AUTH_FAILED: '凭证无效',
        PAUSED: '已暂停',
      },
      deviceOnline: '设备在线',
      deviceOffline: '设备离线',
      noConnection: '未连接',
      connectionFallback: '连接',
      connectionOnline: '在线',
      connectionOffline: '离线',
      runningTasks: (count) => `运行中任务：${count}`,
      openWindow: '打开窗口',
      reconnect: '重新连接',
      pauseTaskIntake: '暂停接收任务',
      resumeTaskIntake: '恢复接收任务',
      openLogFolder: '打开日志目录',
      checkForUpdates: '检查更新',
      quit: '退出',
    },
    browserMenu: {
      newTab: '新建浏览器标签页',
      openDirectory: '打开本地目录...',
    },
  },
  'en-US': {
    tray: {
      tooltip: (version, status) => `AgentSphere ${version} · ${status}`,
      status: {
        UNCONFIGURED: 'Not configured',
        CONNECTING: 'Connecting',
        ONLINE: 'Online',
        DEGRADED: 'Unstable',
        OFFLINE: 'Offline',
        AUTH_FAILED: 'Credentials invalid',
        PAUSED: 'Paused',
      },
      deviceOnline: 'Device online',
      deviceOffline: 'Device offline',
      noConnection: 'No connection',
      connectionFallback: 'Connection',
      connectionOnline: 'online',
      connectionOffline: 'offline',
      runningTasks: (count) => `Running tasks: ${count}`,
      openWindow: 'Open window',
      reconnect: 'Reconnect',
      pauseTaskIntake: 'Pause task intake',
      resumeTaskIntake: 'Resume task intake',
      openLogFolder: 'Open log folder',
      checkForUpdates: 'Check for updates',
      quit: 'Quit',
    },
    browserMenu: {
      newTab: 'New browser tab',
      openDirectory: 'Open local directory...',
    },
  },
};

export function resolveDesktopLocale(
  language: DesktopSettings['language'],
  systemLocale: string,
): DesktopLocale {
  if (language === 'zh-CN' || language === 'en-US') return language;
  return systemLocale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US';
}

export function getDesktopMessages(locale: DesktopLocale): DesktopMessages {
  return MESSAGES[locale];
}

export function localizeConnectionKind(
  kind: string | undefined,
  locale: DesktopLocale,
): string {
  const value = kind?.trim();
  if (!value) return MESSAGES[locale].tray.connectionFallback;
  const mapped = CONNECTION_KIND_LABELS[value.toUpperCase()];
  if (!mapped) return value;
  return locale === 'zh-CN' ? mapped.zh : mapped.en;
}
