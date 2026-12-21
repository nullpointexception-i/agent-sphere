import { TENANT_ID_UNKNOWN } from '@/constants/ui';

export const TENANT_QUERY_ROOT = 'tenant';

export function normalizeTenantKeyId(
  tenantId: number | null | undefined,
): number {
  return tenantId ?? TENANT_ID_UNKNOWN;
}

export function tenantQueryKey(
  tenantId: number | null | undefined,
  ...key: unknown[]
): readonly [string, number, ...unknown[]] {
  return [TENANT_QUERY_ROOT, normalizeTenantKeyId(tenantId), ...key] as const;
}
