export interface PageResult<T> {
  records: T[];
  total: number;
  current?: number;
  size?: number;
  page?: number;
  pageSize?: number;
}

export interface PageParams {
  page?: number;
  size?: number;
  keyword?: string;
}

export interface OffsetPageParams {
  offset?: number;
  limit?: number;
  keyword?: string;
  scope?: string;
  role?: string;
  threadId?: number;
}

export function emptyPage<T>(): PageResult<T> {
  return { records: [], total: 0 };
}

export function resolvePage<T>(raw: any): PageResult<T> {
  if (!raw) return emptyPage<T>();
  if (Array.isArray(raw)) {
    return { records: raw, total: raw.length };
  }
  return {
    records: Array.isArray(raw.records) ? raw.records : [],
    total: Number(raw.total ?? 0),
    current: raw.current ?? raw.page,
    size: raw.size ?? raw.pageSize,
    page: raw.page,
    pageSize: raw.pageSize,
  };
}
