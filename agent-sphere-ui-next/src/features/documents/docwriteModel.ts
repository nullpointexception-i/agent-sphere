import { parseMaybeJson } from '@/features/chat/toolModel';

export const DOCWRITE_TOOL_NAME = 'builtin_6';
export const DOCWRITE_NAME_PATTERN = /doc[_\s-]?write/i;
export const DOCWRITE_ACTIONS = [
  'create',
  'append',
  'patch',
  'get',
  'list',
  'error',
  'unknown',
] as const;

export const DOCWRITE_ACTION_LABEL_KEYS: Record<string, string> = {
  create: 'chat.documentWrite.action.create',
  append: 'chat.documentWrite.action.append',
  patch: 'chat.documentWrite.action.patch',
  get: 'chat.documentWrite.action.get',
  list: 'chat.documentWrite.action.list',
  error: 'chat.documentWrite.action.error',
  unknown: 'chat.documentWrite.action.unknown',
};

export interface DocWriteDocumentSummary {
  documentId: number | null;
  title: string;
  preview: string;
  createdAt: string;
}

export interface DocWriteView {
  documentId: number | null;
  title: string;
  preview: string;
  content: string;
  action: string;
  version: number | null;
  total: number | null;
  createdAt: string;
  updatedAt: string;
  documents: DocWriteDocumentSummary[];
  failed: boolean;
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

function asPositiveId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toolNameFields(content: Record<string, any>): string[] {
  return [
    content.toolName,
    content.toolRef,
    content.displayName,
    content.displayNameEn,
    content.displayNameCn,
    content.name,
  ].filter((value): value is string => typeof value === 'string');
}

export function isDocWriteToolContent(
  content: Record<string, any> | null | undefined,
): boolean {
  if (!content) return false;
  if (content.toolName === DOCWRITE_TOOL_NAME) return true;
  if (
    toolNameFields(content).some((value) => DOCWRITE_NAME_PATTERN.test(value))
  ) {
    return true;
  }
  const artifact = asRecord(parseMaybeJson(content.artifact));
  const args = asRecord(parseMaybeJson(content.args));
  const action = asString(artifact?.action || args?.action).toLowerCase();
  const hasDocumentId =
    asPositiveId(artifact?.documentId) != null ||
    asPositiveId(artifact?.artifactId) != null;
  return (
    hasDocumentId && (DOCWRITE_ACTIONS as readonly string[]).includes(action)
  );
}

function unwrapPayload(raw: unknown): Record<string, any> | null {
  const record = asRecord(raw);
  if (!record) return null;
  const nestedKeys = ['result', 'data', 'artifact', 'output'];
  for (const key of nestedKeys) {
    if (
      record[key] &&
      typeof record[key] === 'object' &&
      !Array.isArray(record[key]) &&
      record.documentId == null &&
      record.title == null &&
      record.documents == null &&
      record.preview == null
    ) {
      return asRecord(record[key]) ?? record;
    }
  }
  return record;
}

function extractDocuments(raw: unknown): DocWriteDocumentSummary[] {
  if (!Array.isArray(raw)) return [];
  const result: DocWriteDocumentSummary[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const documentId =
      asPositiveId(record.documentId) ??
      asPositiveId(record.document_id) ??
      asPositiveId(record.artifactId) ??
      asPositiveId(record.id);
    const title = asString(record.title || record.name);
    const preview = asString(record.preview || record.content);
    if (documentId == null && !title && !preview) continue;
    result.push({
      documentId,
      title,
      preview,
      createdAt: asString(record.createdAt || record.created_at),
    });
  }
  return result;
}

export function extractDocWriteView(
  content: Record<string, any> | null | undefined,
): DocWriteView | null {
  if (!content) return null;
  if (!isDocWriteToolContent(content)) return null;
  const artifact = unwrapPayload(parseMaybeJson(content.artifact));
  const args = unwrapPayload(parseMaybeJson(content.args)) ?? {};
  const source = artifact ?? {};

  const documents = extractDocuments(source.documents);
  const firstDocument = documents[0];
  const documentId =
    asPositiveId(source.documentId) ??
    asPositiveId(source.document_id) ??
    asPositiveId(source.artifactId) ??
    asPositiveId(source.artifact_id) ??
    asPositiveId(source.id) ??
    firstDocument?.documentId ??
    asPositiveId(args.documentId) ??
    asPositiveId(args.document_id) ??
    null;
  const title = asString(
    source.title || source.name || firstDocument?.title || args.title,
  );
  const contentText = asString(source.content);
  const preview = asString(
    source.preview ||
      source.summary ||
      source.message ||
      source.text ||
      contentText ||
      firstDocument?.preview ||
      args.content,
  );
  const action = asString(source.action || args.action).toLowerCase();
  const version =
    asFiniteNumber(source.version) ?? asFiniteNumber(args.version);
  const total = asFiniteNumber(source.total) ?? asFiniteNumber(args.total);
  const createdAt = asString(
    source.createdAt ||
      source.created_at ||
      firstDocument?.createdAt ||
      args.createdAt,
  );
  const updatedAt = asString(source.updatedAt || source.updated_at);
  const failed =
    action === 'error' ||
    action === 'unknown' ||
    (!documentId && !title && documents.length === 0);
  return {
    documentId,
    title,
    preview,
    content: contentText,
    action,
    version,
    total,
    createdAt,
    updatedAt,
    documents,
    failed,
  };
}

export function docWriteActionLabelKey(action?: string | null): string {
  const normalized = String(action || '').toLowerCase();
  return (
    DOCWRITE_ACTION_LABEL_KEYS[normalized] || DOCWRITE_ACTION_LABEL_KEYS.unknown
  );
}
