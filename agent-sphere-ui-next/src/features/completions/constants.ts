import { PAGINATION } from '@/constants/pagination';

export const COMPLETIONS_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;
export const COMPLETIONS_CALLS_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;
export const COMPLETIONS_DATE_RANGE_MAX_DAYS = 90;
export const COMPLETIONS_FORM_ROWS = 4;
export const COMPLETIONS_CONFIG_ROWS = 2;
export const COMPLETIONS_MAX_LENGTH = {
  name: 200,
  description: 2000,
  businessType: 64,
  remark: 500,
} as const;
export const COMPLETIONS_DEFAULT_STATUS = 'ACTIVE';
export const COMPLETIONS_QUERY_ROOT = 'tenant-admin';
export const COMPLETIONS_QUERY_GROUP = 'completions';

export const COMPLETIONS_QUERY_KEYS = {
  list: (
    tenantId: number | undefined,
    page: number,
    keyword: string,
    startTime: string,
    endTime: string,
  ) =>
    [
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'list',
      tenantId,
      page,
      keyword,
      startTime,
      endTime,
    ] as const,
  detail: (tenantId: number | undefined, id: number | null) =>
    [
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'detail',
      tenantId,
      id,
    ] as const,
  prompts: (tenantId: number | undefined, id: number | null) =>
    [
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'prompts',
      tenantId,
      id,
    ] as const,
  calls: (
    tenantId: number | undefined,
    id: number | null,
    page: number,
    size: number,
  ) =>
    [
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'calls',
      tenantId,
      id,
      page,
      size,
    ] as const,
} as const;
