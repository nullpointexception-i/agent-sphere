import {
  CAPABILITY_STATUS,
  CAPABILITY_TYPE,
  type CapabilityType,
  HUB_SCOPE_KINDS,
  type HubScopeKind,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { SKILL_DEFINITION_VERSION } from '@/constants/ui';
import { tenantQueryKey } from '@/utils/queryKeys';
import {
  HUB_SCOPE_LABEL_KEYS,
  PUBLISH_STATE_QUERY_ROOT,
  UNKNOWN_SCOPE_LABEL_KEY,
} from './capabilities.constants';

export interface CapabilityRecord {
  id?: number;
  name?: string;
  description?: string;
  status?: string;
  serverUrl?: string;
  serverType?: string;
  authConfig?: string;
  capabilityKey?: string;
  promptTemplate?: string;
  definition?: string;
  commandTemplate?: string;
  workingDir?: string;
  paramSchema?: string;
  compressEnabled?: boolean;
  accessMode?: string;
  securityLevel?: string;
  approvalScope?: string;
  hubMcpId?: number | null;
  hubSkillId?: number | null;
  hubCliId?: number | null;
  hubVersion?: number | null;
  publishedVersion?: number | null;
  originSkillId?: number | null;
  originVersion?: number | null;
  syncedFromVersion?: number | null;
  originMcpId?: number | null;
  originCliId?: number | null;
  autoUpdate?: boolean | null;
  hasUnpublished?: boolean | null;
  installCount?: number | null;
  displayNameEn?: string;
  displayNameCn?: string;
  [key: string]: unknown;
}

export interface CapabilityFormValues {
  name?: string;
  description?: string;
  serverUrl?: string;
  serverType?: string;
  authConfig?: string;
  capabilityKey?: string;
  compressEnabled?: boolean;
  accessMode?: string;
  securityLevel?: string;
  approvalScope?: string;
  promptTemplate?: string;
  parameters?: string;
  commandTemplate?: string;
  workingDir?: string;
  paramSchema?: string;
}

export interface PlatformAdminContext {
  superAdmin: boolean;
  isPlatformTenant: boolean;
  hasPublishPermission: boolean;
}

export interface PublishContext {
  isPlatform: boolean;
  isPlatformAdmin: boolean;
}

export function isPlatformAdminContext(context: PlatformAdminContext): boolean {
  return (
    context.superAdmin ||
    (context.isPlatformTenant && context.hasPublishPermission)
  );
}

/**
 * Hub publishing only supports PLATFORM and ENTERPRISE.
 * - PLATFORM is only offered to platform administrators (never ORGANIZATION).
 * - ENTERPRISE is automatic for ordinary users; organization users resolve to
 *   their enterprise root on the backend.
 */
export function resolvePublishTargets(
  context: PublishContext,
): HubScopeKind[] {
  if (context.isPlatform) {
    return context.isPlatformAdmin ? [RESOURCE_SCOPE.PLATFORM] : [];
  }
  if (context.isPlatformAdmin) {
    return [RESOURCE_SCOPE.ENTERPRISE, RESOURCE_SCOPE.PLATFORM];
  }
  return [RESOURCE_SCOPE.ENTERPRISE];
}

export function isHubScopeKind(scope: unknown): scope is HubScopeKind {
  return HUB_SCOPE_KINDS.includes(scope as HubScopeKind);
}

export function getHubScopeLabelKey(scope?: string | null): string {
  const normalized = String(scope || '').trim().toUpperCase();
  return HUB_SCOPE_LABEL_KEYS[normalized] || UNKNOWN_SCOPE_LABEL_KEY;
}

export interface CapabilityPublishMeta {
  isInstalledCopy: boolean;
  isPublishedByMe: boolean;
  hubId?: number;
  hubVersion?: number;
  hasUnpublished: boolean;
  autoUpdate: boolean;
}

function toPositiveId(value: unknown): number | undefined {
  const id = typeof value === 'string' ? Number(value) : value;
  return typeof id === 'number' && Number.isFinite(id) && id > 0
    ? id
    : undefined;
}

function toVersion(value: unknown): number | undefined {
  const version = typeof value === 'string' ? Number(value) : value;
  return typeof version === 'number' && Number.isFinite(version)
    ? version
    : undefined;
}

export function getCapabilityPublishMeta(
  type: CapabilityType,
  record: CapabilityRecord,
): CapabilityPublishMeta {
  const hubVersion = toVersion(record.hubVersion);
  const publishedVersion = toVersion(record.publishedVersion);
  const originVersion = toVersion(record.originVersion);
  const syncedFromVersion = toVersion(record.syncedFromVersion);
  let hubId: number | undefined;
  let isInstalledCopy = false;

  if (type === CAPABILITY_TYPE.MCP) {
    hubId = toPositiveId(record.hubMcpId);
    isInstalledCopy =
      Boolean(toPositiveId(record.originMcpId)) || originVersion !== undefined;
  } else if (type === CAPABILITY_TYPE.SKILL) {
    hubId = toPositiveId(record.hubSkillId);
    isInstalledCopy =
      Boolean(toPositiveId(record.originSkillId)) || originVersion !== undefined;
  } else if (type === CAPABILITY_TYPE.CLI) {
    hubId = toPositiveId(record.hubCliId);
    isInstalledCopy =
      Boolean(toPositiveId(record.originCliId)) ||
      originVersion !== undefined ||
      syncedFromVersion !== undefined;
  }

  const isPublishedByMe = Boolean(
    hubId && (hubVersion !== undefined || publishedVersion !== undefined),
  );

  return {
    isInstalledCopy,
    isPublishedByMe,
    hubId,
    hubVersion,
    hasUnpublished: Boolean(record.hasUnpublished),
    autoUpdate: Boolean(record.autoUpdate),
  };
}

export interface PublishStateLike {
  published?: boolean;
  hubVersion?: number | null;
  localVersion?: number | null;
  hasUnpublished?: boolean | null;
  scopeKind?: string | null;
}

export interface PublishStateView {
  status: 'local' | 'published' | 'outdated' | 'installed';
  hubVersion?: number;
  scopeKind?: string;
}

export function getPublishStateView(
  meta: CapabilityPublishMeta,
  state?: PublishStateLike | null,
): PublishStateView {
  const isPublished = meta.isPublishedByMe || Boolean(state?.published);
  if (isPublished) {
    const hubVersion = toVersion(state?.hubVersion) ?? meta.hubVersion;
    const hasUnpublished = Boolean(
      state?.hasUnpublished ?? meta.hasUnpublished,
    );
    return {
      status: hasUnpublished ? 'outdated' : 'published',
      hubVersion,
      scopeKind: state?.scopeKind || undefined,
    };
  }
  if (meta.isInstalledCopy) {
    return { status: 'installed' };
  }
  return { status: 'local' };
}

export function isCapabilityEnabled(status?: string): boolean {
  return status === CAPABILITY_STATUS.ENABLED;
}

export function nextCapabilityStatus(status?: string): string {
  return isCapabilityEnabled(status)
    ? CAPABILITY_STATUS.DISABLED
    : CAPABILITY_STATUS.ENABLED;
}

export function supportsPublish(type: CapabilityType): boolean {
  return type !== CAPABILITY_TYPE.BUILTIN;
}

export function supportsStatusToggle(type: CapabilityType): boolean {
  return (
    type === CAPABILITY_TYPE.SKILL || type === CAPABILITY_TYPE.CLI
  );
}

export function supportsAutoUpdateToggle(type: CapabilityType): boolean {
  return (
    type === CAPABILITY_TYPE.MCP ||
    type === CAPABILITY_TYPE.SKILL ||
    type === CAPABILITY_TYPE.CLI
  );
}

export function supportsMcpTools(type: CapabilityType): boolean {
  return type === CAPABILITY_TYPE.MCP;
}

export function capabilityPublishStateQueryKey(
  tenantId: number | null | undefined,
  type: CapabilityType,
  id?: number,
) {
  return tenantQueryKey(
    tenantId,
    PUBLISH_STATE_QUERY_ROOT,
    type,
    id,
  );
}

export function capabilityPublishStatePrefix(
  tenantId: number | null | undefined,
) {
  return tenantQueryKey(tenantId, PUBLISH_STATE_QUERY_ROOT);
}

export function formatToolSchema(raw?: string): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function parseToolArgs(
  raw: string,
): Record<string, unknown> | null {
  try {
    const parsed = raw.trim() ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function parseSkillDefinition(raw?: string): {
  promptTemplate: string;
  parameters: string;
} {
  if (!raw) return { promptTemplate: '', parameters: '' };
  try {
    const parsed = JSON.parse(raw);
    return {
      promptTemplate:
        typeof parsed?.promptTemplate === 'string' ? parsed.promptTemplate : '',
      parameters:
        parsed?.parameters === undefined || parsed?.parameters === null
          ? ''
          : JSON.stringify(parsed.parameters, null, 2),
    };
  } catch {
    return { promptTemplate: raw, parameters: '' };
  }
}

export function buildMcpPayload(
  values: CapabilityFormValues,
): Record<string, unknown> {
  return {
    name: values.name,
    description: values.description || undefined,
    serverUrl: values.serverUrl,
    serverType: values.serverType,
    authConfig: values.authConfig || undefined,
    capabilityKey: values.capabilityKey || undefined,
    compressEnabled: Boolean(values.compressEnabled),
    accessMode: values.accessMode,
    securityLevel: values.securityLevel,
    approvalScope: values.approvalScope,
  };
}

export function buildSkillDefinition(
  values: Pick<CapabilityFormValues, 'promptTemplate' | 'parameters'>,
): string | null {
  let parameters: unknown;
  if (values.parameters?.trim()) {
    try {
      parameters = JSON.parse(values.parameters);
    } catch {
      return null;
    }
  }
  return JSON.stringify({
    version: SKILL_DEFINITION_VERSION,
    parameters,
    promptTemplate: values.promptTemplate || '',
  });
}

export function buildCliPayload(
  values: CapabilityFormValues,
): Record<string, unknown> {
  return {
    name: values.name,
    commandTemplate: values.commandTemplate,
    workingDir: values.workingDir,
    paramSchema: values.paramSchema || undefined,
    compressEnabled: Boolean(values.compressEnabled),
    accessMode: values.accessMode,
    securityLevel: values.securityLevel,
    approvalScope: values.approvalScope,
  };
}

export type CapabilityPayloadBuildResult =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; error: 'invalid_json' };

export function buildCapabilityPayload(
  type: CapabilityType,
  values: CapabilityFormValues,
): CapabilityPayloadBuildResult {
  if (type === CAPABILITY_TYPE.MCP) {
    return { ok: true, payload: buildMcpPayload(values) };
  }
  if (type === CAPABILITY_TYPE.SKILL) {
    const definition = buildSkillDefinition(values);
    if (!definition) return { ok: false, error: 'invalid_json' };
    return {
      ok: true,
      payload: {
        name: values.name,
        description: values.description || undefined,
        definition,
      },
    };
  }
  return { ok: true, payload: buildCliPayload(values) };
}

export function getCapabilityRecordLabel(
  record: CapabilityRecord,
): string {
  return (
    record.name ||
    record.displayNameEn ||
    record.displayNameCn ||
    `#${record.id ?? ''}`
  );
}
