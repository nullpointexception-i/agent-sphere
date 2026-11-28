import { APPLICATION_SCENE_TYPE } from '@/constants/application';

export const APPLICATION_TYPE_OPTIONS = [
  { value: 'CUSTOM', labelKey: 'applications.type.custom' },
  { value: 'EXTERNAL', labelKey: 'applications.type.external' },
];

export const APPLICATION_STATUS_OPTIONS = [
  { value: 'ACTIVE', labelKey: 'applications.status.active' },
  { value: 'DISABLED', labelKey: 'applications.status.disabled' },
];

export const APPLICATION_VISIBILITY_OPTIONS = [
  { value: 'TENANT', labelKey: 'applications.visibility.tenant' },
  { value: 'PRIVATE', labelKey: 'applications.visibility.private' },
];

export const APPLICATION_ENTRY_MODE_OPTIONS = [
  { value: 'MICRO', labelKey: 'applications.entryMode.micro' },
  { value: 'IFRAME', labelKey: 'applications.entryMode.iframe' },
  { value: 'NEW_TAB', labelKey: 'applications.entryMode.newTab' },
];

export const SCENE_TYPE_OPTIONS = [
  {
    value: APPLICATION_SCENE_TYPE.CHAT,
    labelKey: 'workspace.apps.sceneType.chat',
  },
  { value: APPLICATION_SCENE_TYPE.QA, labelKey: 'workspace.apps.sceneType.qa' },
  {
    value: APPLICATION_SCENE_TYPE.PAGE,
    labelKey: 'workspace.apps.sceneType.page',
  },
  {
    value: APPLICATION_SCENE_TYPE.PERIODIC,
    labelKey: 'workspace.apps.sceneType.periodic',
  },
  {
    value: APPLICATION_SCENE_TYPE.ACTION,
    labelKey: 'workspace.apps.sceneType.action',
  },
];

export const RUN_MODE_OPTIONS = [
  { value: 'READ_ONLY', labelKey: 'workspace.apps.runMode.readOnly' },
  { value: 'WRITE', labelKey: 'workspace.apps.runMode.write' },
];

export function parseJsonObject(value?: string): Record<string, unknown> {
  if (!value) {
    return {};
  }
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('config must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

export function sceneConfigTemplate(type: string): string {
  switch (type) {
    case APPLICATION_SCENE_TYPE.CHAT:
      return JSON.stringify(
        {
          chat: { agentInstanceId: null },
          welcomeKey: '',
          suggestionKeys: [],
          contextScopes: [],
        },
        null,
        2,
      );
    case APPLICATION_SCENE_TYPE.PAGE:
      return JSON.stringify(
        { schema: { type: 'page', components: [] } },
        null,
        2,
      );
    case APPLICATION_SCENE_TYPE.PERIODIC:
      return JSON.stringify(
        {
          enabled: false,
          cron: '0 0 9 * * MON-FRI',
          timezone: 'Asia/Shanghai',
          runAsUserId: null,
          runMode: 'READ_ONLY',
        },
        null,
        2,
      );
    default:
      return JSON.stringify(
        { welcomeKey: '', suggestionKeys: [], contextScopes: [] },
        null,
        2,
      );
  }
}

export function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}
