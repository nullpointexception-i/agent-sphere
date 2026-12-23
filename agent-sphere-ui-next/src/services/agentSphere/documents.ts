import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import { resolvePage, type PageResult } from './types';

export type DocumentScope = 'mine' | 'team';

export interface DocumentSummaryVO {
  id: number;
  title: string;
  contentType?: string | null;
  version?: number | null;
  sessionId?: number | null;
  instanceId?: number | null;
  folderId?: number | null;
  ownerScope?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  contentLength?: number | null;
  preview?: string | null;
  commentCount?: number | null;
}

export interface DocumentVO extends DocumentSummaryVO {
  content?: string | null;
  runId?: number | null;
  shareToken?: string | null;
  updatedBy?: string | null;
}

export interface DocumentFolderVO {
  id: number;
  parentId?: number | null;
  name: string;
  instanceId?: number | null;
  systemKey?: string | null;
  sortOrder?: number | null;
  documentCount?: number | null;
}

export type DocumentCommentStatus = 'OPEN' | 'RESOLVED';

export interface DocumentCommentVO {
  id: number;
  documentId: number;
  parentId?: number | null;
  authorName?: string | null;
  content: string;
  quotedText?: string | null;
  status: DocumentCommentStatus;
  resolvedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  mine: boolean;
  canModerate: boolean;
}

export interface DocumentShareVO {
  token?: string | null;
  shareToken?: string | null;
}

export interface DocumentListParams {
  keyword?: string;
  page: number;
  size: number;
}

export interface DocumentMineListParams extends DocumentListParams {
  folderId?: number | null;
}

export interface DocumentLegacyListParams extends DocumentListParams {
  sessionId: number;
}

export interface UpdateDocumentInput {
  title: string;
  content: string;
}

export interface CreateDocumentFolderInput {
  name: string;
  parentId?: number | null;
}

export interface UpdateDocumentFolderInput {
  name?: string;
  parentId?: number | null;
  moveToRoot?: boolean;
}

export type DocumentFolderDeleteMode = 'move' | 'purge';

export interface CreateDocumentCommentInput {
  content: string;
  quotedText?: string;
  parentId?: number;
}

const toPage = <T>(raw: unknown): PageResult<T> => resolvePage<T>(raw);

export const documentsApi = {
  listMine: (
    params: DocumentMineListParams,
    options?: RequestOptions,
  ) =>
    request<PageResult<DocumentSummaryVO>>(API_PATHS.DOCUMENTS, {
      ...options,
      params: {
        scope: 'mine',
        keyword: params.keyword || undefined,
        folderId: params.folderId,
        page: params.page,
        size: params.size,
      },
    }).then(toPage<DocumentSummaryVO>),

  listTeam: (params: DocumentListParams, options?: RequestOptions) =>
    request<PageResult<DocumentSummaryVO>>(API_PATHS.DOCUMENTS, {
      ...options,
      params: {
        scope: 'team',
        keyword: params.keyword || undefined,
        page: params.page,
        size: params.size,
      },
    }).then(toPage<DocumentSummaryVO>),

  listLegacy: (params: DocumentLegacyListParams, options?: RequestOptions) =>
    request<PageResult<DocumentSummaryVO>>(API_PATHS.DOCUMENTS, {
      ...options,
      params: {
        sessionId: params.sessionId,
        keyword: params.keyword || undefined,
        page: params.page,
        size: params.size,
      },
    }).then(toPage<DocumentSummaryVO>),

  listByInstance: (
    instanceId: number,
    params: DocumentListParams,
    options?: RequestOptions,
  ) =>
    request<PageResult<DocumentSummaryVO>>(
      API_PATHS.DOCUMENT_INSTANCE_DOCS(instanceId),
      {
        ...options,
        params: {
          keyword: params.keyword || undefined,
          page: params.page,
          size: params.size,
        },
      },
    ).then(toPage<DocumentSummaryVO>),

  listBySession: (
    sessionId: number,
    params: DocumentListParams,
    options?: RequestOptions,
  ) =>
    request<PageResult<DocumentSummaryVO>>(
      API_PATHS.DOCUMENT_SESSION_DOCS(sessionId),
      {
        ...options,
        params: {
          keyword: params.keyword || undefined,
          page: params.page,
          size: params.size,
        },
      },
    ).then(toPage<DocumentSummaryVO>),

  get: (id: number, options?: RequestOptions) =>
    request<DocumentVO>(API_PATHS.DOCUMENT_DETAIL(id), options),

  update: (id: number, data: UpdateDocumentInput, options?: RequestOptions) =>
    request<void>(API_PATHS.DOCUMENT_DETAIL(id), {
      ...options,
      method: 'PUT',
      data,
    }),

  delete: (id: number) =>
    request<void>(API_PATHS.DOCUMENT_DETAIL(id), { method: 'DELETE' }),

  batchDelete: (ids: number[]) =>
    request<void>(API_PATHS.DOCUMENT_BATCH, { method: 'DELETE', data: ids }),

  moveDocument: (id: number, folderId: number | null) =>
    request<void>(API_PATHS.DOCUMENT_MOVE(id), {
      method: 'PATCH',
      data: { folderId },
    }),

  folders: (options?: RequestOptions) =>
    request<DocumentFolderVO[]>(API_PATHS.DOCUMENT_FOLDERS, options),

  createFolder: (data: CreateDocumentFolderInput) =>
    request<DocumentFolderVO>(API_PATHS.DOCUMENT_FOLDERS, {
      method: 'POST',
      data: {
        name: data.name,
        parentId: data.parentId ?? undefined,
      },
    }),

  updateFolder: (id: number, data: UpdateDocumentFolderInput) =>
    request<DocumentFolderVO>(API_PATHS.DOCUMENT_FOLDER_DETAIL(id), {
      method: 'PATCH',
      data,
    }),

  deleteFolder: (id: number, mode: DocumentFolderDeleteMode = 'move') =>
    request<void>(API_PATHS.DOCUMENT_FOLDER_DETAIL(id), {
      method: 'DELETE',
      params: { mode },
    }),

  comments: (id: number, options?: RequestOptions) =>
    request<DocumentCommentVO[]>(API_PATHS.DOCUMENT_COMMENTS(id), options),

  createComment: (id: number, data: CreateDocumentCommentInput) =>
    request<DocumentCommentVO>(API_PATHS.DOCUMENT_COMMENTS(id), {
      method: 'POST',
      data,
    }),

  updateComment: (commentId: number, content: string) =>
    request<DocumentCommentVO>(API_PATHS.DOCUMENT_COMMENT_DETAIL(commentId), {
      method: 'PATCH',
      data: { content },
    }),

  deleteComment: (commentId: number) =>
    request<void>(API_PATHS.DOCUMENT_COMMENT_DETAIL(commentId), {
      method: 'DELETE',
    }),

  resolveComment: (commentId: number) =>
    request<DocumentCommentVO>(
      API_PATHS.DOCUMENT_COMMENT_RESOLVE(commentId),
      { method: 'POST' },
    ),

  reopenComment: (commentId: number) =>
    request<DocumentCommentVO>(API_PATHS.DOCUMENT_COMMENT_REOPEN(commentId), {
      method: 'POST',
    }),

  createShare: (id: number) =>
    request<DocumentShareVO>(API_PATHS.DOCUMENT_SHARE(id), { method: 'POST' }),

  getShared: (token: string, options?: RequestOptions) =>
    request<DocumentVO>(API_PATHS.DOCUMENT_SHARED_BY_TOKEN(token), {
      ...options,
      skipAuth: true,
    }),
};
