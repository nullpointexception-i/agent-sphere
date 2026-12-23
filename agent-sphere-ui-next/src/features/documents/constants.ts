import { PAGINATION } from '@/constants/pagination';

export const DOCUMENT_SCOPE = {
  MINE: 'mine',
  TEAM: 'team',
} as const;

export type DocumentScopeValue =
  (typeof DOCUMENT_SCOPE)[keyof typeof DOCUMENT_SCOPE];

export const DOCUMENT_FOLDER_DELETE_MODE = {
  MOVE: 'move',
  PURGE: 'purge',
} as const;

export type DocumentFolderDeleteModeValue =
  (typeof DOCUMENT_FOLDER_DELETE_MODE)[keyof typeof DOCUMENT_FOLDER_DELETE_MODE];

export const DOCUMENT_COMMENT_STATUS = {
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
} as const;

export const DOCUMENT_SYSTEM_KEY = {
  INSTANCE_ROOT: 'INSTANCE_ROOT',
} as const;

export const DOCUMENT_KIND = {
  MARKDOWN: 'markdown',
  TEXT: 'text',
  PDF: 'pdf',
  WORD: 'word',
  OTHER: 'other',
} as const;

export type DocumentKindValue =
  (typeof DOCUMENT_KIND)[keyof typeof DOCUMENT_KIND];

export const DOCUMENT_KIND_LABEL_KEYS: Record<DocumentKindValue, string> = {
  markdown: 'documents.kind.markdown',
  text: 'documents.kind.text',
  pdf: 'documents.kind.pdf',
  word: 'documents.kind.word',
  other: 'documents.kind.other',
};

export const DOCUMENT_FOLDER = {
  UNFILED_ID: 0,
  ROOT_TARGET_VALUE: 0,
} as const;

export const DOCUMENT_PAGE_SIZE = PAGINATION.DEFAULT_PAGE_SIZE;
export const DOCUMENT_COMPACT_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;
export const DOCUMENT_COUNT_QUERY_SIZE = 1;

export const DOCUMENT_SEARCH_DEBOUNCE_MS = 300;
export const DOCUMENT_FOLDER_NAME_MAX_LENGTH = 128;
export const DOCUMENT_TITLE_MAX_LENGTH = 255;
export const DOCUMENT_COMMENT_MAX_LENGTH = 5000;
export const DOCUMENT_QUOTE_MAX_LENGTH = 500;
export const DOCUMENT_QUOTE_PREVIEW_LENGTH = 200;
export const DOCUMENT_PREVIEW_MAX_LENGTH = 160;
export const DOCUMENT_TOC_HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
export const DOCUMENT_TOC_FENCE_PATTERN = /^\s*```/;

export const DOCUMENT_DEEP_LINK_PARAM = 'docId';

export const DOCUMENTS_ROUTE_TITLE_KEYS = {
  title: 'documents.title',
  description: 'documents.description',
} as const;
