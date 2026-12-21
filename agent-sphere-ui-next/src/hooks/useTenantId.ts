import { TENANT_ID_UNKNOWN } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';

export function useTenantId(): number {
  const { user } = useAuth();
  return user?.currentTenantId ?? TENANT_ID_UNKNOWN;
}
