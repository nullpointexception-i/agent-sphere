import { PAGINATION } from '@/constants/pagination';
import { tenantQueryKey } from '@/utils/queryKeys';

export function sessionListQueryKey(
  tenantId: number | null | undefined,
  activeInstanceId: number | undefined,
  keyword: string,
  page: number,
) {
  return tenantQueryKey(
    tenantId,
    'session-search',
    activeInstanceId ?? '',
    keyword,
    page,
  );
}

export function formatSessionListTime(
  value?: string | null,
  locale?: string,
): string {
  if (!value) return '';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return value;
  }
}

export interface SessionPageResult {
  items: any[];
  page: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

export type SessionPageNavItem = number | 'ellipsis';

export function buildSessionPageNav(
  page: number,
  totalPages: number,
): SessionPageNavItem[] {
  const safeTotal = Math.max(1, Math.round(totalPages));
  const safePage = Math.min(safeTotal, Math.max(1, Math.round(page)));
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1);
  }
  const start = Math.max(2, safePage - 2);
  const end = Math.min(safeTotal - 1, safePage + 2);
  const items: SessionPageNavItem[] = [1];
  if (start > 2) items.push('ellipsis');
  for (let index = start; index <= end; index += 1) {
    items.push(index);
  }
  if (end < safeTotal - 1) items.push('ellipsis');
  items.push(safeTotal);
  return items;
}

export async function loadSessionPage(params: {
  fetchPage: (params: {
    offset: number;
    limit: number;
    keyword?: string;
  }) => Promise<any[]>;
  instanceId: number;
  keyword: string;
  page: number;
  pageSize: number;
  maxScanPages?: number;
}): Promise<SessionPageResult> {
  const start = (params.page - 1) * params.pageSize;
  const wanted = start + params.pageSize;
  const maxScanPages =
    params.maxScanPages ?? PAGINATION.SESSION_SEARCH_MAX_PAGES;
  const matched: any[] = [];
  let offset = 0;

  for (let pageIndex = 0; pageIndex < maxScanPages; pageIndex += 1) {
    const rows = await params.fetchPage({
      offset,
      limit: PAGINATION.SESSION_SEARCH_LIMIT,
      keyword: params.keyword || undefined,
    });
    const list = Array.isArray(rows) ? rows : [];
    for (const item of list) {
      if (String(item?.agentInstanceId) === String(params.instanceId)) {
        matched.push(item);
      }
    }
    offset += list.length;
    if (list.length < PAGINATION.SESSION_SEARCH_LIMIT) break;
  }

  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
  const safePage = Math.min(Number(params.page) || 1, totalPages);
  const safeStart = (safePage - 1) * params.pageSize;
  const safeWanted = safeStart + params.pageSize;
  return {
    items: matched.slice(safeStart, safeWanted),
    page: Number(params.page) || 1,
    total,
    totalPages,
    hasNext: matched.length > wanted,
  };
}
