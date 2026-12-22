import {
  hasPermission,
  type PermissionCode,
  PERMISSIONS,
} from '@/constants/permissions';
import {
  ACCESS_MODE,
  APPROVAL_SCOPE,
  CAPABILITY_TYPE,
  type CapabilityType,
  MCP_SERVER_TYPE,
  RESOURCE_SCOPE,
  SECURITY_LEVEL,
} from '@/constants/status';

export interface CapabilityPermissionSet {
  create: PermissionCode | '';
  update: PermissionCode | '';
  remove: PermissionCode | '';
  test: PermissionCode | '';
  publish: PermissionCode | '';
  install: PermissionCode | '';
}

export const CAPABILITY_PERMISSIONS: Record<
  CapabilityType,
  CapabilityPermissionSet
> = {
  [CAPABILITY_TYPE.MCP]: {
    create: PERMISSIONS.CAPABILITY_MCP_CREATE,
    update: PERMISSIONS.CAPABILITY_MCP_UPDATE,
    remove: PERMISSIONS.CAPABILITY_MCP_DELETE,
    test: PERMISSIONS.CAPABILITY_MCP_TEST,
    publish: PERMISSIONS.CAPABILITY_MCP_CREATE,
    install: PERMISSIONS.CAPABILITY_MCP_CREATE,
  },
  [CAPABILITY_TYPE.SKILL]: {
    create: PERMISSIONS.CAPABILITY_SKILL_CREATE,
    update: PERMISSIONS.CAPABILITY_SKILL_UPDATE,
    remove: PERMISSIONS.CAPABILITY_SKILL_DELETE,
    test: '',
    publish: PERMISSIONS.CAPABILITY_SKILL_PUBLISH,
    install: PERMISSIONS.CAPABILITY_SKILL_INSTALL,
  },
  [CAPABILITY_TYPE.CLI]: {
    create: PERMISSIONS.CAPABILITY_CLI_CREATE,
    update: PERMISSIONS.CAPABILITY_CLI_UPDATE,
    remove: PERMISSIONS.CAPABILITY_CLI_DELETE,
    test: '',
    publish: PERMISSIONS.CAPABILITY_CLI_PUBLISH,
    install: PERMISSIONS.CAPABILITY_CLI_INSTALL,
  },
  [CAPABILITY_TYPE.BUILTIN]: {
    create: '',
    update: '',
    remove: '',
    test: '',
    publish: '',
    install: '',
  },
};

export function hasCapabilityPermission(
  permissions: string[] | undefined,
  permission: PermissionCode | '',
): boolean {
  return Boolean(permission) && hasPermission(permissions, permission as PermissionCode);
}

export const CAPABILITY_EMPTY_KEYS: Record<CapabilityType, string> = {
  [CAPABILITY_TYPE.MCP]: 'capabilities.mcpEmpty',
  [CAPABILITY_TYPE.SKILL]: 'capabilities.skillEmpty',
  [CAPABILITY_TYPE.CLI]: 'capabilities.cliEmpty',
  [CAPABILITY_TYPE.BUILTIN]: 'capabilities.builtinEmpty',
};

export const CAPABILITY_FORM_DEFAULTS = {
  serverType: MCP_SERVER_TYPE.HTTP,
  compressEnabled: false,
  accessMode: ACCESS_MODE.READ_WRITE,
  securityLevel: SECURITY_LEVEL.L1,
  approvalScope: APPROVAL_SCOPE.ONCE,
} as const;

export const DEFAULT_TOOL_ARGS = '{}';

export const CAPABILITY_TABLE_COLUMN_WIDTHS = {
  name: 240,
  accessMode: 96,
  securityLevel: 136,
  approvalScope: 136,
  status: 210,
  autoUpdate: 116,
  actions: 380,
} as const;

export const PUBLISH_STATE_QUERY_ROOT = 'capability-publish-state';

export const ENGLISH_LOCALE = 'en-US';

export const HUB_SCOPE_LABEL_KEYS: Record<string, string> = {
  [RESOURCE_SCOPE.PLATFORM]: 'hub.scope.PLATFORM',
  [RESOURCE_SCOPE.ENTERPRISE]: 'hub.scope.ENTERPRISE',
};

export const UNKNOWN_SCOPE_LABEL_KEY = 'resources.scope.UNKNOWN';
