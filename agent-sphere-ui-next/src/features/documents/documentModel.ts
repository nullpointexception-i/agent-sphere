import { ROUTES } from '@/constants/routes';
import type {
  DocumentCommentVO,
  DocumentFolderVO,
  DocumentShareVO,
  DocumentSummaryVO,
} from '@/services/agentSphere/documents';
import { formatDateTime } from '@/utils/format';
import { getWebOrigin } from '@/utils/runtimeEnv';
import {
  DOCUMENT_COMMENT_STATUS,
  DOCUMENT_FOLDER,
  DOCUMENT_KIND,
  DOCUMENT_KIND_LABEL_KEYS,
  DOCUMENT_PREVIEW_MAX_LENGTH,
  DOCUMENT_QUOTE_PREVIEW_LENGTH,
  DOCUMENT_SYSTEM_KEY,
  type DocumentKindValue,
} from './constants';
import { folderPath } from './wikiModel';

export interface DocumentSelection {
  type: 'all' | 'unfiled' | 'folder';
  folderId?: number;
}

export const ALL_DOCUMENTS_SELECTION: DocumentSelection = { type: 'all' };
export const UNFILED_SELECTION: DocumentSelection = { type: 'unfiled' };

export function folderSelection(folderId: number): DocumentSelection {
  return { type: 'folder', folderId };
}

export function isFolderSelected(
  selection: DocumentSelection,
  folderId: number,
): boolean {
  return selection.type === 'folder' && selection.folderId === folderId;
}

export function selectionQueryFolderId(
  selection: DocumentSelection,
): number | undefined {
  if (selection.type === 'all') return undefined;
  if (selection.type === 'unfiled') return DOCUMENT_FOLDER.UNFILED_ID;
  return selection.folderId;
}

export function documentKind(
  document: Pick<DocumentSummaryVO, 'contentType' | 'title'> | null | undefined,
): DocumentKindValue {
  const type = String(document?.contentType || '').toLowerCase();
  const title = String(document?.title || '').toLowerCase();
  if (type.includes('pdf') || title.endsWith('.pdf')) {
    return DOCUMENT_KIND.PDF;
  }
  if (
    type.includes('word') ||
    type.includes('officedocument') ||
    /\.(docx?|rtf)$/.test(title)
  ) {
    return DOCUMENT_KIND.WORD;
  }
  if (
    type.includes('markdown') ||
    type === 'text/md' ||
    /\.(md|markdown)$/.test(title)
  ) {
    return DOCUMENT_KIND.MARKDOWN;
  }
  if (type.includes('text') || /\.txt$/.test(title)) return DOCUMENT_KIND.TEXT;
  return DOCUMENT_KIND.MARKDOWN;
}

export function documentKindLabelKey(kind: DocumentKindValue): string {
  return DOCUMENT_KIND_LABEL_KEYS[kind] || DOCUMENT_KIND_LABEL_KEYS.other;
}

export function documentPreviewText(
  preview: string | null | undefined,
  maxLength: number = DOCUMENT_PREVIEW_MAX_LENGTH,
): string {
  if (!preview) return '';
  const text = preview
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()!-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

export function formatDocumentSize(length?: number | null): string {
  if (!length || length <= 0) return '';
  if (length < 1000) return `${length}`;
  return `${(length / 1000).toFixed(1)}k`;
}

export function documentUpdatedAt(
  value?: string | number | Date | null,
): string {
  return formatDateTime(value);
}

export function documentDownloadName(
  document: Pick<DocumentSummaryVO, 'title' | 'id' | 'contentType'>,
): string {
  const title = (document.title || `document-${document.id}`).trim();
  if (/\.[a-z0-9]{1,5}$/i.test(title)) return title;
  const kind = documentKind(document);
  return `${title}${kind === DOCUMENT_KIND.TEXT ? '.txt' : '.md'}`;
}

export function downloadDocumentText(fileName: string, content: string): void {
  const blob = new Blob([content ?? ''], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function canWriteDocument(
  document: Pick<DocumentSummaryVO, 'createdBy'> | null | undefined,
  currentUsername?: string | null,
  superAdmin?: boolean,
): boolean {
  if (!document) return false;
  if (superAdmin) return true;
  return Boolean(
    currentUsername &&
      document.createdBy &&
      document.createdBy === currentUsername,
  );
}

export function resolveShareToken(
  result: DocumentShareVO | null | undefined,
): string {
  return String(result?.token || result?.shareToken || '').trim();
}

export function buildShareUrl(token: string): string {
  const origin = getWebOrigin();
  const path = ROUTES.DOCUMENT_SHARE(token);
  return origin ? `${origin}${path}` : path;
}

export function folderDisplayLabel(
  folder: Pick<DocumentFolderVO, 'name' | 'systemKey'> | null | undefined,
  systemRootLabel: string,
): string {
  if (!folder) return '';
  if (folder.systemKey === DOCUMENT_SYSTEM_KEY.INSTANCE_ROOT) {
    return systemRootLabel;
  }
  return folder.name;
}

export function parseDocumentId(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function folderBreadcrumb(
  folders: DocumentFolderVO[],
  folderId: number | null | undefined,
): DocumentFolderVO[] {
  return folderPath(folders, folderId);
}

export interface DocumentCommentThread {
  comment: DocumentCommentVO;
  replies: DocumentCommentVO[];
}

export function groupCommentThreads(
  comments: DocumentCommentVO[],
): DocumentCommentThread[] {
  const topLevel = comments.filter((comment) => comment.parentId == null);
  const knownTopIds = new Set(topLevel.map((comment) => comment.id));
  const repliesByParent = new Map<number, DocumentCommentVO[]>();
  const orphanReplies: DocumentCommentVO[] = [];
  for (const comment of comments) {
    if (comment.parentId == null) continue;
    if (knownTopIds.has(comment.parentId)) {
      const list = repliesByParent.get(comment.parentId) ?? [];
      list.push(comment);
      repliesByParent.set(comment.parentId, list);
    } else {
      orphanReplies.push(comment);
    }
  }
  const threads: DocumentCommentThread[] = topLevel.map((comment) => ({
    comment,
    replies: repliesByParent.get(comment.id) ?? [],
  }));
  for (const orphan of orphanReplies) {
    threads.push({ comment: orphan, replies: [] });
  }
  return threads;
}

export function isResolvedComment(
  comment: Pick<DocumentCommentVO, 'status'>,
): boolean {
  return comment.status === DOCUMENT_COMMENT_STATUS.RESOLVED;
}

export function commentQuotePreview(content: string): string {
  const text = String(content || '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > DOCUMENT_QUOTE_PREVIEW_LENGTH
    ? `${text.slice(0, DOCUMENT_QUOTE_PREVIEW_LENGTH)}…`
    : text;
}

export function selectionFolderId(selection: DocumentSelection): number | null {
  if (selection.type === 'folder') return selection.folderId ?? null;
  return null;
}
