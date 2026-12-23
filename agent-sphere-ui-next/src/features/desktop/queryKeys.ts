import { tenantQueryKey } from '@/utils/queryKeys';

export const desktopQueryKeys = {
  toolRuns: (
    tenantId: number | null | undefined,
    connectionId: number | undefined,
    page: number,
  ) => tenantQueryKey(tenantId, 'desktop-device-tool-runs', connectionId, page),
};
