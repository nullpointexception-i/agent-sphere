import { PAGINATION } from '@/constants/pagination';
import { capabilityApi } from '@/services/agentSphere/capabilities';
import {
  CAPABILITY_SPEC_FIELD,
  CAPABILITY_SPEC_TYPE,
  CAPABILITY_SPEC_TYPE_OPTIONS,
  type CapabilitySpecItem,
  capabilitySpecId,
  capabilitySpecKey,
} from './sceneInstanceModel';

export type SceneCapabilityType = (typeof CAPABILITY_SPEC_TYPE_OPTIONS)[number];

export const SCENE_CAPABILITY_QUERY_TYPES: readonly SceneCapabilityType[] =
  CAPABILITY_SPEC_TYPE_OPTIONS;

export const CAPABILITY_OPTION_VALUE_PREFIX = {
  ID: 'id:',
  KEY: 'key:',
} as const;

export interface SceneCapabilityOption {
  value: string;
  label: string;
}

export interface ParsedCapabilityOptionValue {
  id?: number;
  key?: string;
}

export function capabilityOptionValueForId(id: number): string {
  return `${CAPABILITY_OPTION_VALUE_PREFIX.ID}${Math.trunc(id)}`;
}

export function capabilityOptionValueForKey(key: string): string {
  return `${CAPABILITY_OPTION_VALUE_PREFIX.KEY}${key}`;
}

export function parseCapabilityOptionValue(
  value?: string | null,
): ParsedCapabilityOptionValue | null {
  const text = (value ?? '').trim();
  if (text.startsWith(CAPABILITY_OPTION_VALUE_PREFIX.ID)) {
    const id = Number(text.slice(CAPABILITY_OPTION_VALUE_PREFIX.ID.length));
    return Number.isFinite(id) && id > 0 ? { id: Math.trunc(id) } : null;
  }
  if (text.startsWith(CAPABILITY_OPTION_VALUE_PREFIX.KEY)) {
    const key = text.slice(CAPABILITY_OPTION_VALUE_PREFIX.KEY.length).trim();
    return key ? { key } : null;
  }
  return null;
}

/** Current picker value derived from the stored spec (ID takes precedence over key). */
export function capabilitySelectionValue(item: CapabilitySpecItem): string {
  const id = capabilitySpecId(item);
  if (id != null && id > 0) {
    return capabilityOptionValueForId(id);
  }
  const key = capabilitySpecKey(item).trim();
  return key ? capabilityOptionValueForKey(key) : '';
}

/** Replaces the stored capability reference (ID or key) with the selected one. */
export function selectCapabilitySpecItem(
  item: CapabilitySpecItem,
  selection: ParsedCapabilityOptionValue | null | undefined,
): CapabilitySpecItem {
  const raw: Record<string, unknown> = { ...item.raw };
  delete raw[CAPABILITY_SPEC_FIELD.ID];
  delete raw[CAPABILITY_SPEC_FIELD.KEY];
  if (
    selection?.id != null &&
    Number.isFinite(selection.id) &&
    selection.id > 0
  ) {
    raw[CAPABILITY_SPEC_FIELD.ID] = Math.trunc(selection.id);
  } else if (selection?.key?.trim()) {
    raw[CAPABILITY_SPEC_FIELD.KEY] = selection.key.trim();
  }
  return { ...item, raw };
}

/** Switching type invalidates the previous capability reference so a capability of the new type is picked. */
export function changeCapabilitySpecType(
  item: CapabilitySpecItem,
  nextType: string,
): CapabilitySpecItem {
  const raw: Record<string, unknown> = { ...item.raw };
  delete raw[CAPABILITY_SPEC_FIELD.ID];
  delete raw[CAPABILITY_SPEC_FIELD.KEY];
  raw[CAPABILITY_SPEC_FIELD.TYPE] = nextType;
  return { ...item, raw };
}

/** Extracts configured application MCP keys (`config.mcp.<key>`), preserving order and deduping. */
export function parseApplicationMcpKeys(raw?: string | null): string[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return [];
    }
    const mcp = (parsed as Record<string, unknown>).mcp;
    if (!mcp || typeof mcp !== 'object' || Array.isArray(mcp)) {
      return [];
    }
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const [key, spec] of Object.entries(mcp)) {
      const trimmed = key.trim();
      if (!trimmed || seen.has(trimmed) || !spec) continue;
      seen.add(trimmed);
      keys.push(trimmed);
    }
    return keys;
  } catch {
    return [];
  }
}

/** Loads selectable records for one capability type (backend pagination limit for selector lists). */
export async function fetchSceneCapabilityRecords(
  type: string,
): Promise<Array<Record<string, any>>> {
  const selectorParams = {
    page: PAGINATION.DEFAULT_PAGE,
    size: PAGINATION.SELECTOR_LIMIT,
  };
  switch (type) {
    case CAPABILITY_SPEC_TYPE.MCP: {
      const page = await capabilityApi.mcpPage(selectorParams);
      return Array.isArray(page?.records) ? page.records : [];
    }
    case CAPABILITY_SPEC_TYPE.MCP_HUB: {
      const page = await capabilityApi.mcpHub(selectorParams);
      return Array.isArray(page?.records) ? page.records : [];
    }
    case CAPABILITY_SPEC_TYPE.SKILL: {
      const page = await capabilityApi.skillPage(selectorParams);
      return Array.isArray(page?.records) ? page.records : [];
    }
    case CAPABILITY_SPEC_TYPE.SKILL_HUB: {
      const page = await capabilityApi.skillHub(selectorParams);
      return Array.isArray(page?.records) ? page.records : [];
    }
    case CAPABILITY_SPEC_TYPE.CLI: {
      const page = await capabilityApi.cliPage(selectorParams);
      return Array.isArray(page?.records) ? page.records : [];
    }
    case CAPABILITY_SPEC_TYPE.BUILTIN: {
      const rows = await capabilityApi.builtinList();
      return Array.isArray(rows) ? rows : [];
    }
    default:
      return [];
  }
}

/** Whether a record is meaningful as a picker option for the given capability type. */
export function isSelectableCapabilityRecord(
  type: string,
  record: Record<string, any> | null | undefined,
): boolean {
  const id = Number(record?.id);
  if (!record || !Number.isFinite(id) || id <= 0) return false;
  if (type === CAPABILITY_SPEC_TYPE.BUILTIN && record.needConfig === false) {
    return false;
  }
  return true;
}

export function capabilityRecordLabel(
  type: string,
  record: Record<string, any>,
  locale: string,
): string {
  if (type === CAPABILITY_SPEC_TYPE.BUILTIN) {
    const localized =
      locale === 'en-US'
        ? record.displayNameEn || record.displayNameCn
        : record.displayNameCn || record.displayNameEn;
    return localized || record.name || `#${Math.trunc(Number(record.id))}`;
  }
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const key =
    typeof record.capabilityKey === 'string' ? record.capabilityKey.trim() : '';
  return name || key || `#${Math.trunc(Number(record.id))}`;
}
