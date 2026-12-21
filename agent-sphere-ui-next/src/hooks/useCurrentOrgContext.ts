import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { RESOURCE_SCOPE, TENANT_KIND } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { tenantApi } from '@/services/agentSphere/auth';

interface TenantMembership {
  tenantId: number;
  tenantName?: string;
  tenantKind?: string | null;
  pathNames?: string[];
  isCurrent?: boolean;
}

export interface CurrentOrgContext {
  tenantId?: number;
  tenantName?: string;
  tenantKind?: string | null;
  pathNames: string[];
  isLoading: boolean;
  isPlatform: boolean;
  isEnterprise: boolean;
  isOrganization: boolean;
  sharedScope: string;
}

export function useCurrentOrgContext(): CurrentOrgContext {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['my-tenants'],
    queryFn: () => tenantApi.mine(),
  });
  const memberships = (query.data || []) as TenantMembership[];
  const current =
    memberships.find((item) => item.tenantId === user?.currentTenantId) ||
    memberships.find((item) => item.isCurrent);
  const tenantKind = current?.tenantKind || null;
  const isPlatform = tenantKind === TENANT_KIND.PLATFORM;
  const isEnterprise = tenantKind === TENANT_KIND.ENTERPRISE;
  const isOrganization = tenantKind === TENANT_KIND.ORGANIZATION;

  return useMemo(
    () => ({
      tenantId: current?.tenantId ?? user?.currentTenantId,
      tenantName: current?.tenantName ?? user?.currentTenantName,
      tenantKind,
      pathNames: current?.pathNames || [],
      isLoading: query.isLoading,
      isPlatform,
      isEnterprise,
      isOrganization,
      sharedScope: isPlatform
        ? RESOURCE_SCOPE.PLATFORM
        : isEnterprise
          ? RESOURCE_SCOPE.ENTERPRISE
          : RESOURCE_SCOPE.ORGANIZATION,
    }),
    [
      current?.pathNames,
      current?.tenantId,
      current?.tenantName,
      isEnterprise,
      isOrganization,
      isPlatform,
      query.isLoading,
      tenantKind,
      user?.currentTenantId,
      user?.currentTenantName,
    ],
  );
}

export function resolveResourceScopes(
  context: Pick<
    CurrentOrgContext,
    'isPlatform' | 'isEnterprise' | 'isOrganization'
  >,
  canShare: boolean,
): string[] {
  if (!canShare) return [RESOURCE_SCOPE.USER];
  if (context.isOrganization) {
    return [
      RESOURCE_SCOPE.USER,
      RESOURCE_SCOPE.ENTERPRISE,
      RESOURCE_SCOPE.ORGANIZATION,
    ];
  }
  if (context.isEnterprise) {
    return [RESOURCE_SCOPE.USER, RESOURCE_SCOPE.ENTERPRISE];
  }
  if (context.isPlatform) {
    return [RESOURCE_SCOPE.USER, RESOURCE_SCOPE.PLATFORM];
  }
  return [RESOURCE_SCOPE.USER];
}

/** Enterprise shared resources are inherited read-only in organization contexts. */
export function isInheritedResourceScope(
  scope: string | null | undefined,
  context: Pick<CurrentOrgContext, 'isOrganization'>,
): boolean {
  return (
    context.isOrganization === true &&
    String(scope || '').toUpperCase() === RESOURCE_SCOPE.ENTERPRISE
  );
}
