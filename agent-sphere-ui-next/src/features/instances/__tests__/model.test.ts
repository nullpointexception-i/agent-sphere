import { PERMISSIONS } from '@/constants/permissions';
import { COMPLETION_PROTOCOL, RESOURCE_SCOPE } from '@/constants/status';
import {
  INSTANCE_ROLE,
  TENANT_ADMIN_SHARED_RESOURCES,
} from '@/features/instances/constants';
import {
  buildPersonalInstancePayload,
  buildPersonalInstanceSubtitles,
  buildTenantAdminSharedResourcesPath,
  canConsoleChat,
  canManageSharedResources,
  canViewSharedInstances,
  filterAssistantInstances,
  filterPersonalChatInstances,
  isTaskBoundInstance,
  resolveInstancePurpose,
  resolveSharedEnterpriseName,
} from '@/features/instances/model';

describe('instances model', () => {
  it('forces personal instance payloads to the CHAT role', () => {
    const payload = buildPersonalInstancePayload({
      name: '  Personal Agent  ',
      instanceRole: INSTANCE_ROLE.GROUP_ROUTER,
      maxLoopCount: undefined,
    });
    expect(payload.name).toBe('Personal Agent');
    expect(payload.instanceRole).toBe(INSTANCE_ROLE.CHAT);
    expect(payload.completionProtocol).toBe(COMPLETION_PROTOCOL.STRICT_FINISH);
    expect(payload.instanceRole).not.toBe(INSTANCE_ROLE.GROUP_ROUTER);
  });

  it('keeps only personal CHAT instances owned by the current user', () => {
    const rows = [
      {
        id: 1,
        ownerScope: RESOURCE_SCOPE.USER,
        instanceRole: 'CHAT',
        createdBy: 'alice',
      },
      {
        id: 2,
        ownerScope: RESOURCE_SCOPE.USER,
        instanceRole: 'CHAT',
        createdBy: 'bob',
      },
      {
        id: 3,
        ownerScope: RESOURCE_SCOPE.ENTERPRISE,
        instanceRole: 'CHAT',
        createdBy: 'alice',
      },
      {
        id: 4,
        ownerScope: RESOURCE_SCOPE.USER,
        instanceRole: 'GROUP_ROUTER',
        createdBy: 'alice',
      },
      { id: 5, createdBy: 'alice' },
      {
        id: 6,
        ownerScope: RESOURCE_SCOPE.USER,
        instanceRole: 'CHAT',
        usageKind: 'SCENE',
        createdBy: 'alice',
      },
    ];
    expect(
      filterPersonalChatInstances(rows, 'alice').map((item) => item.id),
    ).toEqual([1, 5]);
    expect(filterAssistantInstances(rows).map((item) => item.id)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });

  it('hides scene-managed instances from generic shared lists as double insurance', () => {
    expect(
      filterAssistantInstances([
        { id: 1, usageKind: 'ASSISTANT' },
        { id: 2, usageKind: 'SCENE' },
        { id: 3 },
        { id: 4, businessType: 'APPLICATION' },
        { id: 5, managedApplicationId: 9 },
        { id: 6, managedSceneId: 7 },
      ]).map((item) => item.id),
    ).toEqual([1, 3]);
  });

  it('classifies task-bound instances strictly by chat role and business type', () => {
    expect(
      isTaskBoundInstance({
        instanceRole: 'CHAT',
        businessType: 'sourcing',
      }),
    ).toBe(true);
    expect(
      isTaskBoundInstance({
        instanceRole: 'GROUP_ROUTER',
        businessType: 'SUPER_AGENT',
      }),
    ).toBe(false);
    expect(
      isTaskBoundInstance({
        instanceRole: 'CHAT',
        businessType: 'sourcing',
        usageKind: 'SCENE',
      }),
    ).toBe(false);
    expect(isTaskBoundInstance({ instanceRole: 'CHAT' })).toBe(false);
    expect(
      resolveInstancePurpose({ instanceRole: 'CHAT', businessType: '' }),
    ).toBe('assistant');
    expect(
      resolveInstancePurpose({ instanceRole: 'CHAT', businessType: 'task' }),
    ).toBe('task');
  });

  it('filters console-chat eligibility independently from task classification', () => {
    expect(
      canConsoleChat({
        instanceRole: 'CHAT',
        allowConsoleSession: false,
        businessType: 'sourcing',
      }),
    ).toBe(false);
    expect(
      canConsoleChat({
        instanceRole: 'CHAT',
        allowConsoleSession: true,
        usageKind: 'SCENE',
      }),
    ).toBe(false);
    expect(
      filterPersonalChatInstances(
        [
          {
            id: 10,
            ownerScope: RESOURCE_SCOPE.USER,
            instanceRole: 'CHAT',
            createdBy: 'alice',
            allowConsoleSession: false,
          },
          {
            id: 11,
            ownerScope: RESOURCE_SCOPE.USER,
            instanceRole: 'CHAT',
            createdBy: 'alice',
          },
        ],
        'alice',
      ).map((item) => item.id),
    ).toEqual([11]);
  });

  it('builds subtitles from personal routes without business type fallback', () => {
    const translate = (id: string, values?: Record<string, string>) =>
      values ? `${id}(${Object.values(values).join('|')})` : id;
    const subtitles = buildPersonalInstanceSubtitles(
      [
        { id: 1, modelRouteId: 10, businessType: 'fallback-business' },
        { id: 2, modelRouteId: 11, businessType: 'fallback-business' },
      ],
      [{ id: 10, modelName: 'personal-model' }],
      translate,
    );
    expect(subtitles[1]).toContain('personal-model');
    expect(subtitles[1]).not.toContain('fallback-business');
    expect(subtitles[2]).toContain('chat.noModelConfigured');
    expect(subtitles[2]).not.toContain('fallback-business');
  });

  it('builds the tenant admin shared resources deep link contract', () => {
    expect(
      buildTenantAdminSharedResourcesPath(
        TENANT_ADMIN_SHARED_RESOURCES.TAB.INSTANCES,
      ),
    ).toBe('/tenant-admin?section=sharedResources&tab=instances');
  });

  it('gates shared management and inherited read-only views', () => {
    expect(
      canManageSharedResources([PERMISSIONS.INSTANCE_TENANT], {
        isEnterprise: true,
      }),
    ).toBe(true);
    expect(
      canManageSharedResources([PERMISSIONS.INSTANCE_TENANT], {
        isEnterprise: false,
      }),
    ).toBe(false);
    expect(
      canViewSharedInstances([PERMISSIONS.INSTANCE_READ], {
        isEnterprise: false,
        isOrganization: true,
      }),
    ).toBe(true);
    expect(
      canViewSharedInstances([PERMISSIONS.INSTANCE_READ], {
        isEnterprise: true,
        isOrganization: false,
      }),
    ).toBe(false);
  });

  it('resolves the enterprise owner name from the tenant path', () => {
    expect(
      resolveSharedEnterpriseName({
        pathNames: ['Platform', 'Acme', 'Org'],
        tenantName: 'Org',
      }),
    ).toBe('Acme');
    expect(resolveSharedEnterpriseName({ tenantName: 'Acme' })).toBe('Acme');
  });
});
