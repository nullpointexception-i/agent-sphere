import {
  APPLICATION_ENTRY_MODE,
  APPLICATION_RUN_STATUS,
  APPLICATION_STATUS,
  APPLICATION_TRIGGER,
  APPLICATION_TYPE,
  RESOURCE_SCOPE,
  RESOURCE_SCOPE_OPTIONS,
  RUN_MODE,
  SCENE_TYPE,
} from '@/constants/status';
import type {
  ApplicationFormValues,
  ApplicationMemberVO,
  ApplicationSceneVO,
  ApplicationVO,
  SceneFormValues,
} from './types';

export { parsePositiveInt } from '@/utils/number';

export const APPLICATION_OWNER_SCOPE_OPTIONS = RESOURCE_SCOPE_OPTIONS;

const OWNER_SCOPE_SET = new Set<string>(RESOURCE_SCOPE_OPTIONS);

export function normalizeApplicationOwnerScope(
  value?: string | null,
): string | undefined {
  const normalized = String(value ?? '')
    .trim()
    .toUpperCase();
  if (!normalized) return undefined;
  return OWNER_SCOPE_SET.has(normalized) ? normalized : undefined;
}

export interface ApplicationOrgContext {
  isPlatform?: boolean;
  isEnterprise?: boolean;
  isOrganization?: boolean;
}

export interface ApplicationWriteOptions {
  userId?: number;
  username?: string;
  canManageTenant: boolean;
  orgContext?: ApplicationOrgContext;
  memberRole?: string | null;
  allowPlatformScope?: boolean;
}

export interface ApplicationActionOptions extends ApplicationWriteOptions {
  canUpdate: boolean;
}

export interface SharedApplicationScopeOptions {
  canManageTenant: boolean;
  orgContext?: ApplicationOrgContext;
  allowPlatformScope?: boolean;
}

export const MANAGEMENT_APP_TYPE_OPTIONS = [
  APPLICATION_TYPE.SYSTEM,
  APPLICATION_TYPE.CUSTOM,
  APPLICATION_TYPE.EXTERNAL,
] as const;

export const APPLICATION_STATUS_OPTIONS = [
  APPLICATION_STATUS.ACTIVE,
  APPLICATION_STATUS.DISABLED,
] as const;

export const CUSTOM_ENTRY_MODE_OPTIONS = [
  APPLICATION_ENTRY_MODE.WORKBENCH,
] as const;

export const EXTERNAL_ENTRY_MODE_OPTIONS = [
  APPLICATION_ENTRY_MODE.MICRO,
  APPLICATION_ENTRY_MODE.IFRAME,
  APPLICATION_ENTRY_MODE.NEW_TAB,
] as const;

export const APPLICATION_TRIGGER_TYPE = {
  MANUAL: APPLICATION_TRIGGER.MANUAL,
  CRON: 'CRON',
  EVENT: 'EVENT',
  PAGE: 'PAGE',
} as const;

export const APPLICATION_MEMBER_ROLE = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const;

export const APPLICATION_MEMBER_ROLE_OPTIONS = [
  APPLICATION_MEMBER_ROLE.OWNER,
  APPLICATION_MEMBER_ROLE.ADMIN,
  APPLICATION_MEMBER_ROLE.MEMBER,
] as const;

export const APPLICATION_MANAGER_ROLES = new Set<string>([
  APPLICATION_MEMBER_ROLE.OWNER,
  APPLICATION_MEMBER_ROLE.ADMIN,
]);

export const DEFAULT_MEMBER_ROLE = APPLICATION_MEMBER_ROLE.MEMBER;

export const DEFAULT_SORT_ORDER = 100;
export const RESERVED_APP_KEY_PREFIX = 'system-';
export const APP_KEY_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
export const SCENE_KEY_PATTERN = APP_KEY_PATTERN;
export const ACTIVE_RULE_PATTERN = /^\/apps\/[a-z0-9-]+$/;

export const FILE_ICON_PREFIX = 'file:';

export const APP_ICON_LIMITS = {
  TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const,
  MAX_BYTES: 5 * 1024 * 1024,
};

export const APP_ICON_ACCEPT = APP_ICON_LIMITS.TYPES.join(',');

export function iconFileKey(icon?: string | null): string | undefined {
  const raw = (icon || '').trim();
  if (!raw.startsWith(FILE_ICON_PREFIX)) return undefined;
  const key = raw.slice(FILE_ICON_PREFIX.length).trim();
  return key || undefined;
}

export const FIELD_LIMITS = {
  appKey: 64,
  name: 128,
  description: 512,
  icon: 256,
  entryUrl: 1024,
  activeRule: 256,
  remark: 512,
  sceneKey: 64,
  sceneName: 128,
  sceneDescription: 512,
} as const;

export const SCENE_CONFIG_KEY = {
  WELCOME_KEY: 'welcomeKey',
  SUGGESTION_KEYS: 'suggestionKeys',
  CONTEXT_SCOPES: 'contextScopes',
  SCHEMA: 'schema',
  ENABLED: 'enabled',
  CRON: 'cron',
  TIMEZONE: 'timezone',
  RUN_AS_USER_ID: 'runAsUserId',
  RUN_MODE: 'runMode',
  PAGE_TYPE: 'type',
  COMPONENTS: 'components',
} as const;

export const SCENE_PAGE_TYPE = 'page';
export const DEFAULT_SCENE_TIMEZONE = 'Asia/Shanghai';

export const APPLICATION_TYPE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_TYPE.SYSTEM]: 'apps.type.SYSTEM',
  [APPLICATION_TYPE.CUSTOM]: 'apps.type.CUSTOM',
  [APPLICATION_TYPE.EXTERNAL]: 'apps.type.EXTERNAL',
};

export const SCENE_TYPE_LABEL_KEYS: Record<string, string> = {
  [SCENE_TYPE.CHAT]: 'apps.sceneType.CHAT',
  [SCENE_TYPE.QA]: 'apps.sceneType.QA',
  [SCENE_TYPE.PAGE]: 'apps.sceneType.PAGE',
  [SCENE_TYPE.PERIODIC]: 'apps.sceneType.PERIODIC',
  [SCENE_TYPE.ACTION]: 'apps.sceneType.ACTION',
};

export const RUN_STATUS_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_RUN_STATUS.QUEUED]: 'apps.runStatus.QUEUED',
  [APPLICATION_RUN_STATUS.RUNNING]: 'apps.runStatus.RUNNING',
  [APPLICATION_RUN_STATUS.WAITING_APPROVAL]: 'apps.runStatus.WAITING_APPROVAL',
  [APPLICATION_RUN_STATUS.SUCCEEDED]: 'apps.runStatus.SUCCEEDED',
  [APPLICATION_RUN_STATUS.FAILED]: 'apps.runStatus.FAILED',
  [APPLICATION_RUN_STATUS.CANCELLED]: 'apps.runStatus.CANCELLED',
};

export const INSTANCE_STATUS_LABEL_KEYS: Record<string, string> = {
  ENABLED: 'apps.statusValue.ACTIVE',
  ACTIVE: 'apps.statusValue.ACTIVE',
  DISABLED: 'apps.statusValue.DISABLED',
  INACTIVE: 'apps.statusValue.DISABLED',
};

export const ENTRY_MODE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_ENTRY_MODE.WORKBENCH]: 'apps.entryModeValue.WORKBENCH',
  [APPLICATION_ENTRY_MODE.MICRO]: 'apps.entryModeValue.MICRO',
  [APPLICATION_ENTRY_MODE.IFRAME]: 'apps.entryModeValue.IFRAME',
  [APPLICATION_ENTRY_MODE.NEW_TAB]: 'apps.entryModeValue.NEW_TAB',
};

export const TRIGGER_TYPE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_TRIGGER_TYPE.MANUAL]: 'apps.triggerTypeValue.MANUAL',
  [APPLICATION_TRIGGER_TYPE.CRON]: 'apps.triggerTypeValue.CRON',
  [APPLICATION_TRIGGER_TYPE.EVENT]: 'apps.triggerTypeValue.EVENT',
  [APPLICATION_TRIGGER_TYPE.PAGE]: 'apps.triggerTypeValue.PAGE',
};

export const MEMBER_ROLE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_MEMBER_ROLE.OWNER]: 'apps.memberRoleValue.OWNER',
  [APPLICATION_MEMBER_ROLE.ADMIN]: 'apps.memberRoleValue.ADMIN',
  [APPLICATION_MEMBER_ROLE.MEMBER]: 'apps.memberRoleValue.MEMBER',
};

function labelKey(
  keys: Record<string, string>,
  value: string | null | undefined,
  fallback: string,
): string {
  if (!value) return fallback;
  return keys[value] ?? fallback;
}

export function applicationTypeLabelKey(value?: string | null): string {
  return labelKey(APPLICATION_TYPE_LABEL_KEYS, value, 'apps.type.UNKNOWN');
}

export function sceneTypeLabelKey(value?: string | null): string {
  return labelKey(SCENE_TYPE_LABEL_KEYS, value, 'apps.sceneType.UNKNOWN');
}

export function runStatusLabelKey(value?: string | null): string {
  return labelKey(RUN_STATUS_LABEL_KEYS, value, 'apps.runStatus.UNKNOWN');
}

export function entryModeLabelKey(value?: string | null): string {
  return labelKey(ENTRY_MODE_LABEL_KEYS, value, 'apps.entryModeValue.UNKNOWN');
}

export function triggerTypeLabelKey(value?: string | null): string {
  return labelKey(
    TRIGGER_TYPE_LABEL_KEYS,
    value,
    'apps.triggerTypeValue.UNKNOWN',
  );
}

export function memberRoleLabelKey(value?: string | null): string {
  return labelKey(
    MEMBER_ROLE_LABEL_KEYS,
    value,
    'apps.memberRoleValue.UNKNOWN',
  );
}

export function statusValueLabelKey(value?: string | null): string {
  if (value === APPLICATION_STATUS.ACTIVE) return 'apps.statusValue.ACTIVE';
  if (value === APPLICATION_STATUS.DISABLED) return 'apps.statusValue.DISABLED';
  return 'apps.statusValue.UNKNOWN';
}

export function instanceStatusLabelKey(value?: string | null): string {
  const normalized = value?.trim().toUpperCase();
  return labelKey(
    INSTANCE_STATUS_LABEL_KEYS,
    normalized,
    'apps.statusValue.UNKNOWN',
  );
}

export function nextToggleStatus(status?: string | null): string {
  return status === APPLICATION_STATUS.ACTIVE
    ? APPLICATION_STATUS.DISABLED
    : APPLICATION_STATUS.ACTIVE;
}

export function isSystemApplication(
  app?: Pick<ApplicationVO, 'appType'> | null,
): boolean {
  return app?.appType === APPLICATION_TYPE.SYSTEM;
}

export function isApplicationManagerRole(role?: string | null): boolean {
  return role ? APPLICATION_MANAGER_ROLES.has(role) : false;
}

export function findMemberRole(
  members: ApplicationMemberVO[] | undefined,
  userId?: number,
): string | undefined {
  if (!members?.length || userId == null) return undefined;
  return members.find((member) => member.userId === userId)?.memberRole;
}

export function canManageSharedApplicationScope(
  scope: string | null | undefined,
  options: SharedApplicationScopeOptions,
): boolean {
  const normalized = normalizeApplicationOwnerScope(scope);
  if (!normalized || !options.canManageTenant) return false;
  const context = options.orgContext;
  if (normalized === RESOURCE_SCOPE.ENTERPRISE) {
    return context?.isEnterprise === true;
  }
  if (normalized === RESOURCE_SCOPE.ORGANIZATION) {
    return context?.isOrganization === true;
  }
  if (normalized === RESOURCE_SCOPE.PLATFORM) {
    return options.allowPlatformScope !== false && context?.isPlatform === true;
  }
  return false;
}

export function canWriteApplication(
  app: ApplicationVO | null | undefined,
  options: ApplicationWriteOptions,
): boolean {
  if (!app || isSystemApplication(app)) return false;
  const scope = normalizeApplicationOwnerScope(app.ownerScope);
  if (!scope) return false;
  if (scope === RESOURCE_SCOPE.USER) {
    const ownerMatches =
      app.ownerUserId != null &&
      options.userId != null &&
      app.ownerUserId === options.userId;
    return ownerMatches || isApplicationManagerRole(options.memberRole);
  }
  return canManageSharedApplicationScope(scope, options);
}

export function canEditApplication(
  app: ApplicationVO | null | undefined,
  options: ApplicationActionOptions,
): boolean {
  if (!options.canUpdate) return false;
  return canWriteApplication(app, options);
}

export function canToggleApplicationStatus(
  app: ApplicationVO | null | undefined,
  options: ApplicationActionOptions,
): boolean {
  return canEditApplication(app, options);
}

export function canDeleteApplication(
  app: ApplicationVO | null | undefined,
  options: ApplicationWriteOptions & { canDelete: boolean },
): boolean {
  if (!options.canDelete) return false;
  return canWriteApplication(app, options);
}

export function sharedFilterScopes(
  orgContext?: ApplicationOrgContext,
): string[] {
  if (orgContext?.isOrganization) {
    return [RESOURCE_SCOPE.ORGANIZATION, RESOURCE_SCOPE.ENTERPRISE];
  }
  if (orgContext?.isEnterprise) {
    return [RESOURCE_SCOPE.ENTERPRISE];
  }
  return [];
}

export function defaultSharedAppScope(
  orgContext?: ApplicationOrgContext,
): string | undefined {
  if (orgContext?.isOrganization) return RESOURCE_SCOPE.ORGANIZATION;
  if (orgContext?.isEnterprise) return RESOURCE_SCOPE.ENTERPRISE;
  return undefined;
}

export function creatableSharedScopes(
  orgContext: ApplicationOrgContext | undefined,
  canManageTenant: boolean,
  allowPlatformScope = false,
): string[] {
  return sharedFilterScopes(orgContext).filter((scope) =>
    canManageSharedApplicationScope(scope, {
      canManageTenant,
      orgContext,
      allowPlatformScope,
    }),
  );
}

export function isReadOnlyInheritedApplication(
  app: ApplicationVO | null | undefined,
  orgContext?: ApplicationOrgContext,
): boolean {
  return (
    normalizeApplicationOwnerScope(app?.ownerScope) ===
      RESOURCE_SCOPE.ENTERPRISE && orgContext?.isOrganization === true
  );
}

export function parseJsonObject(
  raw?: string | null,
): Record<string, unknown> | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return undefined;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

export function isValidConfigJson(raw?: string | null): boolean {
  if (!raw?.trim()) return true;
  return parseJsonObject(raw) !== undefined;
}

export function sceneConfigTemplate(sceneType?: string | null): string {
  if (sceneType === SCENE_TYPE.PAGE) {
    return JSON.stringify(
      {
        [SCENE_CONFIG_KEY.SCHEMA]: {
          [SCENE_CONFIG_KEY.PAGE_TYPE]: SCENE_PAGE_TYPE,
          [SCENE_CONFIG_KEY.COMPONENTS]: [],
        },
      },
      null,
      2,
    );
  }
  if (sceneType === SCENE_TYPE.PERIODIC) {
    return JSON.stringify(
      {
        [SCENE_CONFIG_KEY.ENABLED]: false,
        [SCENE_CONFIG_KEY.CRON]: '',
        [SCENE_CONFIG_KEY.TIMEZONE]: DEFAULT_SCENE_TIMEZONE,
        [SCENE_CONFIG_KEY.RUN_AS_USER_ID]: null,
        [SCENE_CONFIG_KEY.RUN_MODE]: RUN_MODE.READ_ONLY,
      },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      [SCENE_CONFIG_KEY.WELCOME_KEY]: '',
      [SCENE_CONFIG_KEY.SUGGESTION_KEYS]: [],
      [SCENE_CONFIG_KEY.CONTEXT_SCOPES]: [],
    },
    null,
    2,
  );
}

function trimToUndefined(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function buildApplicationPayload(
  values: ApplicationFormValues,
  editing?: ApplicationVO | null,
): Record<string, unknown> {
  const appType = editing?.appType || values.appType || APPLICATION_TYPE.CUSTOM;
  const external = appType === APPLICATION_TYPE.EXTERNAL;
  const payload: Record<string, unknown> = {
    appKey: editing?.appKey || values.appKey.trim(),
    name: values.name.trim(),
    description: trimToUndefined(values.description),
    icon: trimToUndefined(values.icon),
    appType,
    entryMode: external
      ? values.entryMode || APPLICATION_ENTRY_MODE.MICRO
      : APPLICATION_ENTRY_MODE.WORKBENCH,
    entryUrl: external ? trimToUndefined(values.entryUrl) : undefined,
    activeRule: external ? trimToUndefined(values.activeRule) : undefined,
    sortOrder: values.sortOrder ?? DEFAULT_SORT_ORDER,
    status: values.status || APPLICATION_STATUS.ACTIVE,
    remark: trimToUndefined(values.remark),
    config: values.config?.trim() ?? '',
  };
  if (!editing) {
    payload.ownerScope =
      normalizeApplicationOwnerScope(values.ownerScope) ?? RESOURCE_SCOPE.USER;
  }
  return payload;
}

export function buildScenePayload(
  values: SceneFormValues,
  editing?: ApplicationSceneVO | null,
): Record<string, unknown> {
  return {
    sceneKey: editing?.sceneKey || values.sceneKey.trim(),
    name: trimToUndefined(values.name),
    description: trimToUndefined(values.description),
    sceneType: values.sceneType || SCENE_TYPE.CHAT,
    sortOrder: values.sortOrder ?? DEFAULT_SORT_ORDER,
    status: values.status || APPLICATION_STATUS.ACTIVE,
    remark: trimToUndefined(values.remark),
    config: values.config?.trim() ?? '',
  };
}
