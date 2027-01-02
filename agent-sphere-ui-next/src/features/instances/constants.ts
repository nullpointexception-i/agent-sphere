import { CAPABILITY_TYPE, RESOURCE_SCOPE } from '@/constants/status';

export const INSTANCE_ROLE = {
  CHAT: 'CHAT',
  GROUP_ROUTER: 'GROUP_ROUTER',
  PROJECT_ROUTER: 'PROJECT_ROUTER',
  ROUTER: 'ROUTER',
  WORKER: 'WORKER',
  WATCHDOG: 'WATCHDOG',
} as const;

export const INSTANCE_USAGE_KIND = {
  ASSISTANT: 'ASSISTANT',
  SCENE: 'SCENE',
} as const;

export const INSTANCE_PURPOSE = {
  ASSISTANT: 'assistant',
  TASK: 'task',
} as const;

export type InstancePurpose =
  (typeof INSTANCE_PURPOSE)[keyof typeof INSTANCE_PURPOSE];

export type InstanceUsageKind =
  (typeof INSTANCE_USAGE_KIND)[keyof typeof INSTANCE_USAGE_KIND];

export type InstanceRole = (typeof INSTANCE_ROLE)[keyof typeof INSTANCE_ROLE];

export const PERSONAL_INSTANCE_SCOPE = RESOURCE_SCOPE.USER;
export const PERSONAL_INSTANCE_ROLE = INSTANCE_ROLE.CHAT;
export const PERSONAL_INSTANCE_ROLES = [PERSONAL_INSTANCE_ROLE] as const;
export const SHARED_INSTANCE_SCOPE = RESOURCE_SCOPE.ENTERPRISE;
export const INSTANCE_PROMPT_MAX_LENGTH = 5000;

export const INSTANCE_VIEW = {
  PERSONAL: 'personal',
  SHARED: 'shared',
} as const;

export type InstanceView = (typeof INSTANCE_VIEW)[keyof typeof INSTANCE_VIEW];

export const INSTANCE_ROLE_LABEL_KEYS: Record<string, string> = {
  [INSTANCE_ROLE.CHAT]: 'instances.role.CHAT',
  [INSTANCE_ROLE.GROUP_ROUTER]: 'instances.role.GROUP_ROUTER',
  [INSTANCE_ROLE.PROJECT_ROUTER]: 'instances.role.PROJECT_ROUTER',
  [INSTANCE_ROLE.ROUTER]: 'instances.role.ROUTER',
  [INSTANCE_ROLE.WORKER]: 'instances.role.WORKER',
  [INSTANCE_ROLE.WATCHDOG]: 'instances.role.WATCHDOG',
};

export const INSTANCE_ROLE_FALLBACK_LABEL_KEY = 'instances.role.CHAT';

export const BINDING_TYPE = {
  MCP: 'mcp',
  MCP_HUB: 'mcp_hub',
  SKILL: 'skill',
  SKILL_HUB: 'skill_hub',
  CLI: 'cli',
  BUILTIN: 'builtin',
  LOCAL_TOOL: 'local_tool',
} as const;

export type BindingType = (typeof BINDING_TYPE)[keyof typeof BINDING_TYPE];

export const BINDABLE_TYPES = [
  CAPABILITY_TYPE.MCP,
  CAPABILITY_TYPE.SKILL,
  CAPABILITY_TYPE.CLI,
  CAPABILITY_TYPE.BUILTIN,
] as const;

export const BINDING_TYPE_BY_CAPABILITY: Record<string, string> = {
  [CAPABILITY_TYPE.MCP]: BINDING_TYPE.MCP,
  [CAPABILITY_TYPE.SKILL]: BINDING_TYPE.SKILL,
  [CAPABILITY_TYPE.CLI]: BINDING_TYPE.CLI,
  [CAPABILITY_TYPE.BUILTIN]: BINDING_TYPE.BUILTIN,
};

export const BUILTIN_BINDING_TYPE =
  BINDING_TYPE_BY_CAPABILITY[CAPABILITY_TYPE.BUILTIN];

export const BINDING_CATEGORY_ORDER = [
  BINDING_TYPE.MCP,
  BINDING_TYPE.MCP_HUB,
  BINDING_TYPE.SKILL,
  BINDING_TYPE.SKILL_HUB,
  BINDING_TYPE.CLI,
  BINDING_TYPE.BUILTIN,
  BINDING_TYPE.LOCAL_TOOL,
] as const;

export const HUB_BINDING_TYPES = [
  BINDING_TYPE.MCP_HUB,
  BINDING_TYPE.SKILL_HUB,
] as const;

export const BINDING_TYPE_LABEL_KEYS: Record<string, string> = {
  [BINDING_TYPE.MCP]: 'capabilities.bindingType.mcp',
  [BINDING_TYPE.MCP_HUB]: 'capabilities.bindingType.mcp_hub',
  [BINDING_TYPE.SKILL]: 'capabilities.bindingType.skill',
  [BINDING_TYPE.SKILL_HUB]: 'capabilities.bindingType.skill_hub',
  [BINDING_TYPE.CLI]: 'capabilities.bindingType.cli',
  [BINDING_TYPE.BUILTIN]: 'capabilities.bindingType.builtin',
  [BINDING_TYPE.LOCAL_TOOL]: 'capabilities.bindingType.localTool',
};

export const BINDING_TYPE_UNKNOWN_LABEL_KEY =
  'capabilities.bindingType.unknown';
export const ACCESS_MODE_FALLBACK_LABEL_KEY = 'capabilities.accessReadWrite';
export const SECURITY_LEVEL_FALLBACK_LABEL_KEY = 'capabilities.securityL1';

export const TENANT_ADMIN_QUERY_PARAMS = {
  SECTION: 'section',
  TAB: 'tab',
} as const;

export const TENANT_ADMIN_SHARED_RESOURCES = {
  SECTION: 'sharedResources',
  TAB: {
    MODELS: 'models',
    INSTANCES: 'instances',
    CAPABILITIES: 'capabilities',
    COMPLETIONS: 'completions',
  },
} as const;
