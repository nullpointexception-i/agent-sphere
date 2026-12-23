import type { DocumentListParams } from '@/services/agentSphere/documents';
import { tenantQueryKey } from '@/utils/queryKeys';

const DOCUMENT_ROOT = 'documents';

export const documentQueryKeys = {
  all: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, DOCUMENT_ROOT),
  folders: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, DOCUMENT_ROOT, 'folders'),
  minePage: (
    tenantId: number | null | undefined,
    params: { page: number; size: number; keyword: string; folderId?: number },
  ) =>
    tenantQueryKey(
      tenantId,
      DOCUMENT_ROOT,
      'mine',
      params.folderId,
      params.keyword,
      params.page,
      params.size,
    ),
  teamPage: (
    tenantId: number | null | undefined,
    params: { page: number; size: number; keyword: string },
  ) =>
    tenantQueryKey(
      tenantId,
      DOCUMENT_ROOT,
      'team',
      params.keyword,
      params.page,
      params.size,
    ),
  mineCount: (tenantId: number | null | undefined, key: string) =>
    tenantQueryKey(tenantId, DOCUMENT_ROOT, 'mine-count', key),
  detail: (tenantId: number | null | undefined, documentId?: number | null) =>
    tenantQueryKey(tenantId, DOCUMENT_ROOT, 'detail', documentId),
  comments: (tenantId: number | null | undefined, documentId?: number | null) =>
    tenantQueryKey(tenantId, DOCUMENT_ROOT, 'comments', documentId),
  collection: (
    tenantId: number | null | undefined,
    mode: string,
    targetId: number,
    params: DocumentListParams & { keyword?: string },
  ) =>
    tenantQueryKey(
      tenantId,
      DOCUMENT_ROOT,
      'collection',
      mode,
      targetId,
      params.keyword || '',
      params.page,
      params.size,
    ),
  shared: (token: string) => ['documents', 'shared', token] as const,
};
