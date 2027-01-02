import { APP_LOCALE_LABEL_KEYS, APP_LOCALES } from '@/constants/locale';
import { ROUTES } from '@/constants/routes';

export const AUTH_LOCALES = APP_LOCALES;

export const AUTH_LOCALE_LABEL_KEYS = APP_LOCALE_LABEL_KEYS;

export const SSO_QUERY_OTC = 'otc';
export const SSO_QUERY_ERROR = 'error';
export const SHOWCASE_AUTO_ROTATE_MS = 6500;

export const REMEMBERED_LOGIN_STORAGE_PREFIX =
  'agent-sphere-ui-next:remembered-login:';

export interface RememberedLogin {
  username: string;
  password: string;
}

export function rememberedLoginStorageKey(origin: string): string {
  const normalized = String(origin || '')
    .trim()
    .replace(/\/+$/, '');
  return `${REMEMBERED_LOGIN_STORAGE_PREFIX}${normalized || 'default'}`;
}

export function readRememberedLogin(key: string): RememberedLogin | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedLogin> | null;
    if (!parsed || typeof parsed.username !== 'string') return null;
    return {
      username: parsed.username,
      password: typeof parsed.password === 'string' ? parsed.password : '',
    };
  } catch {
    return null;
  }
}

export function writeRememberedLogin(
  key: string,
  credentials: RememberedLogin,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(credentials));
  } catch {
    // Ignore unavailable or full storage.
  }
}

export function clearRememberedLogin(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore unavailable storage.
  }
}

export type ShowcaseTone =
  'blue' | 'amber' | 'green' | 'purple' | 'teal' | 'rose' | 'indigo' | 'slate';

export type ShowcaseIconKey =
  | 'robot'
  | 'api'
  | 'app'
  | 'message'
  | 'file'
  | 'clock'
  | 'thunder'
  | 'team'
  | 'lock'
  | 'global'
  | 'database'
  | 'key'
  | 'apartment'
  | 'safety';

export interface ShowcaseCard {
  key: string;
  tone: ShowcaseTone;
  icons: ShowcaseIconKey[];
  titleId: string;
}

export interface ShowcaseSlide {
  key: string;
  titleId: string;
  cards: ShowcaseCard[];
}

export const AUTH_SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    key: 'agents',
    titleId: 'auth.showcaseAgentsTitle',
    cards: [
      {
        key: 'agents-plan',
        tone: 'blue',
        icons: ['robot', 'api', 'app'],
        titleId: 'auth.workflowAgentsPlan',
      },
      {
        key: 'agents-deliver',
        tone: 'purple',
        icons: ['message', 'file', 'app'],
        titleId: 'auth.workflowAgentsDeliver',
      },
      {
        key: 'agents-compose',
        tone: 'teal',
        icons: ['api', 'key', 'thunder'],
        titleId: 'auth.workflowAgentsCompose',
      },
      {
        key: 'agents-delegate',
        tone: 'amber',
        icons: ['team', 'robot', 'app'],
        titleId: 'auth.workflowAgentsDelegate',
      },
      {
        key: 'agents-track',
        tone: 'green',
        icons: ['message', 'file', 'safety'],
        titleId: 'auth.workflowAgentsTrack',
      },
      {
        key: 'agents-presets',
        tone: 'indigo',
        icons: ['database', 'robot', 'thunder'],
        titleId: 'auth.workflowAgentsPresets',
      },
    ],
  },
  {
    key: 'automation',
    titleId: 'auth.showcaseAutomationTitle',
    cards: [
      {
        key: 'automation-schedule',
        tone: 'amber',
        icons: ['clock', 'thunder', 'robot'],
        titleId: 'auth.workflowAutomationSchedule',
      },
      {
        key: 'automation-connect',
        tone: 'blue',
        icons: ['api', 'database', 'app'],
        titleId: 'auth.workflowAutomationConnect',
      },
      {
        key: 'automation-reuse',
        tone: 'green',
        icons: ['key', 'team', 'thunder'],
        titleId: 'auth.workflowAutomationReuse',
      },
      {
        key: 'automation-events',
        tone: 'purple',
        icons: ['clock', 'global', 'robot'],
        titleId: 'auth.workflowAutomationEvents',
      },
      {
        key: 'automation-orchestrate',
        tone: 'rose',
        icons: ['message', 'file', 'app'],
        titleId: 'auth.workflowAutomationOrchestrate',
      },
      {
        key: 'automation-monitor',
        tone: 'slate',
        icons: ['database', 'safety', 'thunder'],
        titleId: 'auth.workflowAutomationMonitor',
      },
    ],
  },
  {
    key: 'security',
    titleId: 'auth.showcaseSecurityTitle',
    cards: [
      {
        key: 'security-approval',
        tone: 'rose',
        icons: ['lock', 'safety', 'file'],
        titleId: 'auth.workflowSecurityApproval',
      },
      {
        key: 'security-access',
        tone: 'indigo',
        icons: ['team', 'apartment', 'global'],
        titleId: 'auth.workflowSecurityAccess',
      },
      {
        key: 'security-audit',
        tone: 'slate',
        icons: ['file', 'safety', 'database'],
        titleId: 'auth.workflowSecurityAudit',
      },
      {
        key: 'security-isolation',
        tone: 'blue',
        icons: ['apartment', 'lock', 'global'],
        titleId: 'auth.workflowSecurityIsolation',
      },
      {
        key: 'security-roles',
        tone: 'purple',
        icons: ['key', 'team', 'safety'],
        titleId: 'auth.workflowSecurityRoles',
      },
      {
        key: 'security-secrets',
        tone: 'amber',
        icons: ['key', 'lock', 'database'],
        titleId: 'auth.workflowSecuritySecrets',
      },
    ],
  },
];

export function safeRedirect(
  raw: string | null,
  fallback: string = ROUTES.CHAT,
): string {
  if (!raw?.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

/** Desktop console uses the full web shell, so legacy minimal-chat redirects map to /chat. */
export function resolveLoginRedirect(
  raw: string | null,
  desktop: boolean,
  fallback: string = ROUTES.CHAT,
): string {
  const target = safeRedirect(raw, fallback);
  if (!desktop) return target;
  if (target === ROUTES.CHAT_LITE) return ROUTES.CHAT;
  if (target.startsWith(`${ROUTES.CHAT_LITE}/`)) {
    return `${ROUTES.CHAT}${target.slice(ROUTES.CHAT_LITE.length)}`;
  }
  return target;
}

export function providerInitial(
  name?: string | null,
  code?: string | null,
): string {
  const source = (name || code || '').trim();
  if (!source) return '?';
  return source.charAt(0).toUpperCase();
}
