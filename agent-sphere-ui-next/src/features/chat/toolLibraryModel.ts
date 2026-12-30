import { parseMaybeJson } from '@/features/chat/toolModel';

export const TOOL_LIBRARY_TOOL_NAME = 'builtin_28';

export const TOOL_LIBRARY_ACTION = {
  GROUPS: 'groups',
  LIST: 'list',
  SEARCH: 'search',
  LOAD: 'load',
  LOADED: 'loaded',
  UNLOAD: 'unload',
} as const;

export interface ToolLibraryToolItem {
  toolId: string;
  name: string;
  displayName: string;
  group: string;
  description: string;
  access: string;
  loaded: boolean;
  approvalRequired: boolean;
}

export interface ToolLibraryLoadedItem {
  toolId: string;
  toolName: string;
  name: string;
}

export interface ToolLibraryFailedItem {
  toolId: string;
  error: string;
}

export interface ToolLibraryGroupItem {
  groupId: string;
  name: string;
  toolCount: number | null;
  loadedCount: number | null;
}

export interface ToolLibraryView {
  action: string;
  query: string;
  group: string;
  error: string;
  message: string;
  total: number | null;
  page: number | null;
  pageSize: number | null;
  hasMore: boolean;
  tools: ToolLibraryToolItem[];
  groups: ToolLibraryGroupItem[];
  loaded: ToolLibraryLoadedItem[];
  alreadyLoaded: string[];
  failed: ToolLibraryFailedItem[];
  removed: number | null;
  activeToolCount: number | null;
  requested: number | null;
  hint: string;
}

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : null;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeTool(
  raw: unknown,
  forceLoaded?: boolean,
): ToolLibraryToolItem | null {
  const record = asRecord(raw);
  if (!record) return null;
  const toolId = asString(record.toolId);
  const name = asString(record.name);
  const displayName = asString(record.displayName);
  if (!toolId && !name && !displayName) return null;
  return {
    toolId,
    name,
    displayName,
    group: asString(record.group),
    description: asString(record.description),
    access: asString(record.access),
    loaded: forceLoaded ?? asBoolean(record.loaded),
    approvalRequired: asBoolean(record.approvalRequired),
  };
}

function normalizeLoadedItem(raw: unknown): ToolLibraryLoadedItem | null {
  const record = asRecord(raw);
  if (!record) return null;
  const toolId = asString(record.toolId);
  const toolName = asString(record.toolName);
  const name = asString(record.name) || toolName || toolId;
  if (!toolId && !name) return null;
  return { toolId, toolName, name };
}

function normalizeGroupItem(raw: unknown): ToolLibraryGroupItem | null {
  const record = asRecord(raw);
  if (!record) return null;
  const groupId = asString(record.groupId);
  const name = asString(record.name);
  if (!groupId && !name) return null;
  return {
    groupId,
    name,
    toolCount: asNumber(record.toolCount),
    loadedCount: asNumber(record.loadedCount),
  };
}

function normalizeFailedItem(raw: unknown): ToolLibraryFailedItem | null {
  const record = asRecord(raw);
  if (!record) return null;
  const toolId = asString(record.toolId);
  const error = asString(record.error) || 'unknown_error';
  if (!toolId && !error) return null;
  return { toolId, error };
}

function toList<T>(
  raw: unknown,
  normalize: (item: unknown) => T | null,
): T[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalize)
    .filter((item): item is T => item !== null);
}

export function isToolLibraryToolContent(
  content: Record<string, any> | null | undefined,
): boolean {
  if (!content) return false;
  if (content.toolName === TOOL_LIBRARY_TOOL_NAME) return true;
  return [content.displayName, content.displayNameEn].some(
    (value) =>
      typeof value === 'string' && /tool\s*library|工具库/i.test(value),
  );
}

export function extractToolLibraryView(
  content: Record<string, any> | null | undefined,
): ToolLibraryView | null {
  if (!isToolLibraryToolContent(content)) return null;
  const args = asRecord(parseMaybeJson(content?.args));
  const artifactParsed = parseMaybeJson(content?.artifact);
  const artifact = asRecord(artifactParsed);
  const meta = asRecord(content?.meta);
  const action = asString(
    artifact?.action || args?.action || meta?.action,
  ).toLowerCase();
  const query =
    asString(args?.query) || asString(meta?.query) || asString(artifact?.query);
  const group =
    asString(args?.group) || asString(meta?.group) || asString(artifact?.group);
  const toolIds = Array.isArray(args?.toolIds) ? args.toolIds : null;
  return {
    action,
    query,
    group,
    error: asString(artifact?.error) || asString(meta?.error),
    message:
      asString(artifact?.message) ||
      asString(meta?.message) ||
      (typeof artifactParsed === 'string' ? artifactParsed.trim() : ''),
    total: asNumber(artifact?.total) ?? asNumber(meta?.total),
    page: asNumber(artifact?.page),
    pageSize: asNumber(artifact?.pageSize),
    hasMore: asBoolean(artifact?.hasMore),
    tools: toList(artifact?.tools, (item) =>
      normalizeTool(item, action === TOOL_LIBRARY_ACTION.LOADED ? true : undefined),
    ),
    groups: toList(artifact?.groups, normalizeGroupItem),
    loaded: toList(artifact?.loaded, normalizeLoadedItem),
    alreadyLoaded: Array.isArray(artifact?.alreadyLoaded)
      ? artifact.alreadyLoaded.map(asString).filter(Boolean)
      : [],
    failed: toList(artifact?.failed, normalizeFailedItem),
    removed: asNumber(artifact?.removed) ?? asNumber(meta?.removed),
    activeToolCount: asNumber(artifact?.activeToolCount),
    requested: toolIds ? toolIds.length : asNumber(meta?.requested),
    hint: asString(artifact?.hint),
  };
}
