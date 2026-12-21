import { PAGINATION } from '@/constants/pagination';
import { tenantQueryKey } from '@/utils/queryKeys';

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
export const COMPLETIONS_STATUS = {
  ACTIVE: 'ACTIVE',
} as const;
export const COMPLETIONS_QUERY_ROOT = 'tenant-admin';
export const COMPLETIONS_QUERY_GROUP = 'completions';

export const completionsQueryPrefix = (tenantId: number | undefined) =>
  tenantQueryKey(tenantId, COMPLETIONS_QUERY_ROOT, COMPLETIONS_QUERY_GROUP);

export const completionsModelRoutesQueryKey = (tenantId: number | undefined) =>
  tenantQueryKey(tenantId, 'completions-model-routes');

export const COMPLETIONS_QUERY_KEYS = {
  list: (
    tenantId: number | undefined,
    page: number,
    keyword: string,
    startTime: string,
    endTime: string,
  ) =>
    tenantQueryKey(
      tenantId,
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'list',
      page,
      keyword,
      startTime,
      endTime,
    ),
  detail: (tenantId: number | undefined, id: number | null) =>
    tenantQueryKey(
      tenantId,
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'detail',
      id,
    ),
  prompts: (tenantId: number | undefined, id: number | null) =>
    tenantQueryKey(
      tenantId,
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'prompts',
      id,
    ),
  calls: (
    tenantId: number | undefined,
    id: number | null,
    page: number,
    size: number,
  ) =>
    tenantQueryKey(
      tenantId,
      COMPLETIONS_QUERY_ROOT,
      COMPLETIONS_QUERY_GROUP,
      'calls',
      id,
      page,
      size,
    ),
} as const;
