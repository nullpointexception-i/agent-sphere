import { PAGINATION } from '@/constants/pagination';
import { applicationApi } from '@/services/agentSphere/applications';
import type { ApplicationVO } from './types';

/** Resolves one application from the paginated app list by its unique appKey. */
export async function fetchApplicationByKey(
  appKey: string,
): Promise<ApplicationVO | null> {
  const trimmed = appKey.trim();
  if (!trimmed) return null;
  const page = await applicationApi.listApps({
    page: PAGINATION.DEFAULT_PAGE,
    pageSize: PAGINATION.SELECTOR_LIMIT,
    keyword: trimmed,
  });
  const records = (page?.records ?? []) as ApplicationVO[];
  return records.find((item) => item.appKey === trimmed) ?? null;
}
