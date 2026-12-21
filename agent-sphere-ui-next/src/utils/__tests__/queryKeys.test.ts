import { applicationQueryKeys } from '@/features/applications/queryKeys';
import { COLLAB_QUERY_KEYS } from '@/features/collab/constants';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import {
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
} from '@/features/platform-admin/constants';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { TENANT_ADMIN_QUERY_KEYS } from '@/features/tenant-admin/tenantAdmin.constants';
import { tenantQueryKey } from '@/utils/queryKeys';

describe('tenant query keys', () => {
  it('prefixes keys with the tenant id and falls back to zero', () => {
    expect(tenantQueryKey(7, 'session-usage', 12)).toEqual([
      'tenant',
      7,
      'session-usage',
      12,
    ]);
    expect(tenantQueryKey(null, 'devices')).toEqual(['tenant', 0, 'devices']);
    expect(tenantQueryKey(undefined, 'devices')).toEqual([
      'tenant',
      0,
      'devices',
    ]);
  });

  it('builds tenant scoped keys through feature key factories', () => {
    expect(COLLAB_QUERY_KEYS.messages(5, 9)).toEqual([
      'tenant',
      5,
      'im-messages',
      9,
    ]);
    expect(COLLAB_QUERY_KEYS.conversationDetails(5)).toEqual([
      'tenant',
      5,
      'im-conversation-detail',
    ]);
    expect(applicationQueryKeys.manage(5, 1, 'k', 'SYSTEM', 'ACTIVE')).toEqual([
      'tenant',
      5,
      'apps-manage',
      1,
      'k',
      'SYSTEM',
      'ACTIVE',
      undefined,
      undefined,
      undefined,
    ]);
    expect(applicationQueryKeys.detailRuns(5, 11)).toEqual([
      'tenant',
      5,
      'app-detail-runs',
      11,
    ]);
    expect(instanceQueryKeys.all(5)).toEqual(['tenant', 5, 'instances-all']);
    expect(
      instanceQueryKeys.workerCapabilityOptions(5, 'mcp', 'en-US'),
    ).toEqual(['tenant', 5, 'worker-capability-options', 'mcp', 'en-US']);
    expect(settingsQueryKeys.routeOptions(5)).toEqual([
      'tenant',
      5,
      'model-routes',
    ]);
    expect(settingsQueryKeys.hub(5, 'MCP', 1, '', 'ALL')).toEqual([
      'tenant',
      5,
      'hub',
      'MCP',
      1,
      '',
      'ALL',
    ]);
    expect(TENANT_ADMIN_QUERY_KEYS.ROLES(5)).toEqual([
      'tenant',
      5,
      'tenant-admin',
      'roles',
    ]);
    expect(TENANT_ADMIN_QUERY_KEYS.ROLES(5)).not.toEqual(
      TENANT_ADMIN_QUERY_KEYS.ROLES(6),
    );
    expect(platformAdminQueryKey(5, PLATFORM_ADMIN_QUERY_KEYS.TENANTS)).toEqual(
      ['tenant', 5, 'platform-admin', 'tenants'],
    );
  });
});
