import { useQuery } from '@tanstack/react-query';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { RESOURCE_SCOPE } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import {
  useCurrentOrgContext,
  type CurrentOrgContext,
} from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import {
  canWriteApplication,
  findMemberRole,
  isSystemApplication,
  normalizeApplicationOwnerScope,
  type ApplicationWriteOptions,
} from '../model';
import { applicationQueryKeys } from '../queryKeys';
import type { ApplicationMemberVO, ApplicationVO } from '../types';

export interface ApplicationAccessResult {
  canWrite: boolean;
  canManageTenant: boolean;
  currentMemberRole?: string;
  orgContext: CurrentOrgContext;
  writeOptions: ApplicationWriteOptions;
}

export function useApplicationAccess(
  app: ApplicationVO | null | undefined,
  options: { allowPlatformScope?: boolean } = {},
): ApplicationAccessResult {
  const { permissions, user } = useAuth();
  const orgContext = useCurrentOrgContext();
  const tenantId = useTenantId();
  const canManageTenant = hasPermission(
    permissions,
    PERMISSIONS.APPLICATION_TENANT_MANAGE,
  );
  const scope = normalizeApplicationOwnerScope(app?.ownerScope);
  const isOwner = Boolean(
    app && user?.id != null && app.ownerUserId === user.id,
  );
  const needsMemberLookup =
    Boolean(app?.id) &&
    scope === RESOURCE_SCOPE.USER &&
    !isOwner &&
    !isSystemApplication(app);
  const membersQuery = useQuery({
    queryKey: applicationQueryKeys.members(tenantId, app?.id),
    queryFn: () => applicationApi.members(app?.id as number),
    enabled: needsMemberLookup,
  });
  const currentMemberRole = needsMemberLookup
    ? findMemberRole(
        (membersQuery.data ?? []) as ApplicationMemberVO[],
        user?.id,
      )
    : undefined;
  const writeOptions: ApplicationWriteOptions = {
    userId: user?.id,
    username: user?.username,
    canManageTenant,
    orgContext,
    memberRole: currentMemberRole,
    allowPlatformScope: options.allowPlatformScope ?? false,
  };
  const canWrite = canWriteApplication(app, writeOptions);
  return {
    canWrite,
    canManageTenant,
    currentMemberRole,
    orgContext,
    writeOptions,
  };
}
