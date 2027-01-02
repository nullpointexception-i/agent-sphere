import {
  APPLICATION_ENTRY_MODE,
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  RESOURCE_SCOPE,
} from '@/constants/status';
import {
  applicationCardMetaLabelKeys,
  applicationTypeLabelKey,
  buildApplicationPayload,
  buildScenePayload,
  canDeleteApplication,
  canEditApplication,
  canToggleApplicationStatus,
  canWriteApplication,
  creatableSharedScopes,
  defaultSharedAppScope,
  entryModeLabelKey,
  findMemberRole,
  iconFileKey,
  instanceStatusLabelKey,
  isReadOnlyInheritedApplication,
  isSystemApplication,
  isValidConfigJson,
  knownEntryModeLabelKey,
  nextToggleStatus,
  normalizeApplicationOwnerScope,
  parseApplicationConfig,
  parseJsonObject,
  runStatusLabelKey,
  sceneConfigTemplate,
  sceneTypeLabelKey,
  serializeApplicationConfig,
  sharedFilterScopes,
  statusValueLabelKey,
  systemEntryLabelKey,
} from '@/features/applications/model';

const ENTERPRISE_CONTEXT = {
  isPlatform: false,
  isEnterprise: true,
  isOrganization: false,
};
const ORGANIZATION_CONTEXT = {
  isPlatform: false,
  isEnterprise: false,
  isOrganization: true,
};
const PLATFORM_CONTEXT = {
  isPlatform: true,
  isEnterprise: false,
  isOrganization: false,
};

describe('application model helpers', () => {
  it('parses only plain JSON objects', () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonObject('')).toBeUndefined();
    expect(parseJsonObject('[1,2]')).toBeUndefined();
    expect(parseJsonObject('"text"')).toBeUndefined();
    expect(parseJsonObject('{bad')).toBeUndefined();
    expect(isValidConfigJson('')).toBe(true);
    expect(isValidConfigJson('{}')).toBe(true);
    expect(isValidConfigJson('[]')).toBe(false);
  });

  it('maps label keys with safe fallbacks', () => {
    expect(applicationTypeLabelKey(APPLICATION_TYPE.SYSTEM)).toBe(
      'apps.type.SYSTEM',
    );
    expect(applicationTypeLabelKey('OTHER')).toBe('apps.type.UNKNOWN');
    expect(sceneTypeLabelKey('CHAT')).toBe('apps.sceneType.CHAT');
    expect(sceneTypeLabelKey(undefined)).toBe('apps.sceneType.UNKNOWN');
    expect(runStatusLabelKey('RUNNING')).toBe('apps.runStatus.RUNNING');
    expect(runStatusLabelKey('BAD')).toBe('apps.runStatus.UNKNOWN');
    expect(entryModeLabelKey('NEW_TAB')).toBe('apps.entryModeValue.NEW_TAB');
    expect(entryModeLabelKey('native')).toBe('apps.entryModeValue.NATIVE');
    expect(knownEntryModeLabelKey('NATIVE')).toBe('apps.entryModeValue.NATIVE');
    expect(knownEntryModeLabelKey('BAD')).toBeUndefined();
    expect(systemEntryLabelKey('projects')).toBe('apps.systemEntry.PROJECTS');
    expect(systemEntryLabelKey('UNKNOWN')).toBeUndefined();
    expect(
      applicationCardMetaLabelKeys({
        appType: APPLICATION_TYPE.SYSTEM,
        entryKey: 'PROJECTS',
        entryMode: APPLICATION_ENTRY_MODE.NATIVE,
      }),
    ).toEqual(['apps.type.SYSTEM', 'apps.systemEntry.PROJECTS']);
    expect(
      applicationCardMetaLabelKeys({
        appType: APPLICATION_TYPE.SYSTEM,
        entryMode: APPLICATION_ENTRY_MODE.NATIVE,
      }),
    ).toEqual(['apps.type.SYSTEM', 'apps.entryModeValue.NATIVE']);
    expect(
      applicationCardMetaLabelKeys({
        appType: APPLICATION_TYPE.EXTERNAL,
        entryMode: APPLICATION_ENTRY_MODE.NEW_TAB,
      }),
    ).toEqual(['apps.entryModeValue.NEW_TAB']);
    expect(
      applicationCardMetaLabelKeys({
        appType: APPLICATION_TYPE.CUSTOM,
        entryMode: 'UNKNOWN_MODE',
      }),
    ).toEqual(['apps.entryModeValue.OTHER']);
    expect(statusValueLabelKey(APPLICATION_STATUS.ACTIVE)).toBe(
      'apps.statusValue.ACTIVE',
    );
    expect(statusValueLabelKey(undefined)).toBe('apps.statusValue.UNKNOWN');
    expect(instanceStatusLabelKey('ENABLED')).toBe('apps.statusValue.ACTIVE');
    expect(instanceStatusLabelKey('disabled')).toBe(
      'apps.statusValue.DISABLED',
    );
    expect(instanceStatusLabelKey(null)).toBe('apps.statusValue.UNKNOWN');
  });

  it('normalizes only the four ownership scope values', () => {
    expect(normalizeApplicationOwnerScope(' enterprise ')).toBe(
      RESOURCE_SCOPE.ENTERPRISE,
    );
    expect(normalizeApplicationOwnerScope('ORGANIZATION')).toBe(
      RESOURCE_SCOPE.ORGANIZATION,
    );
    expect(normalizeApplicationOwnerScope('PLATFORM')).toBe(
      RESOURCE_SCOPE.PLATFORM,
    );
    expect(normalizeApplicationOwnerScope('USER')).toBe(RESOURCE_SCOPE.USER);
    expect(normalizeApplicationOwnerScope('TENANT')).toBeUndefined();
    expect(normalizeApplicationOwnerScope('PRIVATE')).toBeUndefined();
    expect(normalizeApplicationOwnerScope('')).toBeUndefined();
    expect(normalizeApplicationOwnerScope(undefined)).toBeUndefined();
  });

  it('derives shared application scopes from the organization context', () => {
    expect(sharedFilterScopes(ENTERPRISE_CONTEXT)).toEqual([
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(sharedFilterScopes(ORGANIZATION_CONTEXT)).toEqual([
      RESOURCE_SCOPE.ORGANIZATION,
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(sharedFilterScopes(PLATFORM_CONTEXT)).toEqual([]);
    expect(defaultSharedAppScope(ENTERPRISE_CONTEXT)).toBe(
      RESOURCE_SCOPE.ENTERPRISE,
    );
    expect(defaultSharedAppScope(ORGANIZATION_CONTEXT)).toBe(
      RESOURCE_SCOPE.ORGANIZATION,
    );
    expect(defaultSharedAppScope(PLATFORM_CONTEXT)).toBeUndefined();
    expect(creatableSharedScopes(ENTERPRISE_CONTEXT, true)).toEqual([
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(creatableSharedScopes(ORGANIZATION_CONTEXT, true)).toEqual([
      RESOURCE_SCOPE.ORGANIZATION,
    ]);
    expect(creatableSharedScopes(ENTERPRISE_CONTEXT, false)).toEqual([]);
    expect(
      isReadOnlyInheritedApplication(
        {
          id: 1,
          appKey: 'shared',
          ownerScope: RESOURCE_SCOPE.ENTERPRISE,
        },
        ORGANIZATION_CONTEXT,
      ),
    ).toBe(true);
    expect(
      isReadOnlyInheritedApplication(
        {
          id: 1,
          appKey: 'shared',
          ownerScope: RESOURCE_SCOPE.ENTERPRISE,
        },
        ENTERPRISE_CONTEXT,
      ),
    ).toBe(false);
  });

  it('enforces owner and shared scope write rules', () => {
    const personalApp = {
      id: 2,
      appKey: 'mine',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.USER,
      ownerUserId: 7,
    };
    const enterpriseApp = {
      id: 3,
      appKey: 'corp',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.ENTERPRISE,
    };
    const organizationApp = {
      id: 4,
      appKey: 'org',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.ORGANIZATION,
    };
    const platformApp = {
      id: 5,
      appKey: 'platform',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.PLATFORM,
    };
    const systemApp = {
      id: 6,
      appKey: 'system-a',
      appType: APPLICATION_TYPE.SYSTEM,
      ownerScope: RESOURCE_SCOPE.PLATFORM,
    };

    expect(
      canWriteApplication(personalApp, {
        userId: 7,
        canManageTenant: false,
      }),
    ).toBe(true);
    expect(
      canWriteApplication(personalApp, {
        userId: 8,
        canManageTenant: false,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(personalApp, {
        userId: 8,
        canManageTenant: true,
        orgContext: ENTERPRISE_CONTEXT,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(personalApp, {
        userId: 8,
        canManageTenant: false,
        memberRole: 'ADMIN',
      }),
    ).toBe(true);
    expect(
      canWriteApplication(personalApp, {
        userId: 8,
        canManageTenant: false,
        memberRole: 'MEMBER',
      }),
    ).toBe(false);
    expect(
      canWriteApplication(enterpriseApp, {
        canManageTenant: true,
        orgContext: ENTERPRISE_CONTEXT,
      }),
    ).toBe(true);
    expect(
      canWriteApplication(enterpriseApp, {
        canManageTenant: true,
        orgContext: ORGANIZATION_CONTEXT,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(enterpriseApp, {
        canManageTenant: false,
        orgContext: ENTERPRISE_CONTEXT,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(organizationApp, {
        canManageTenant: true,
        orgContext: ORGANIZATION_CONTEXT,
      }),
    ).toBe(true);
    expect(
      canWriteApplication(organizationApp, {
        canManageTenant: true,
        orgContext: ENTERPRISE_CONTEXT,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(platformApp, {
        canManageTenant: true,
        orgContext: PLATFORM_CONTEXT,
      }),
    ).toBe(true);
    expect(
      canWriteApplication(platformApp, {
        canManageTenant: true,
        orgContext: PLATFORM_CONTEXT,
        allowPlatformScope: false,
      }),
    ).toBe(false);
    expect(
      canWriteApplication(systemApp, {
        canManageTenant: true,
        orgContext: PLATFORM_CONTEXT,
      }),
    ).toBe(false);
    expect(isSystemApplication(systemApp)).toBe(true);
    expect(
      canWriteApplication(
        { id: 9, appKey: 'legacy' },
        { canManageTenant: true, orgContext: ENTERPRISE_CONTEXT },
      ),
    ).toBe(false);
    expect(findMemberRole([], 7)).toBeUndefined();
    expect(
      findMemberRole(
        [
          {
            id: 1,
            applicationId: 2,
            userId: 7,
            memberRole: 'OWNER',
          },
        ],
        7,
      ),
    ).toBe('OWNER');
  });

  it('toggles application status and enforces action permissions', () => {
    expect(nextToggleStatus(APPLICATION_STATUS.ACTIVE)).toBe(
      APPLICATION_STATUS.DISABLED,
    );
    expect(nextToggleStatus(APPLICATION_STATUS.DISABLED)).toBe(
      APPLICATION_STATUS.ACTIVE,
    );
    const ownApp = {
      id: 2,
      appKey: 'mine',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.USER,
      ownerUserId: 7,
    };
    const sharedApp = {
      id: 3,
      appKey: 'corp',
      appType: APPLICATION_TYPE.CUSTOM,
      ownerScope: RESOURCE_SCOPE.ENTERPRISE,
    };
    const systemApp = {
      id: 1,
      appKey: 'system-a',
      appType: APPLICATION_TYPE.SYSTEM,
      ownerScope: RESOURCE_SCOPE.USER,
      ownerUserId: 7,
    };
    const personalOptions = {
      canUpdate: true,
      userId: 7,
      canManageTenant: false,
    };
    expect(canEditApplication(ownApp, personalOptions)).toBe(true);
    expect(
      canEditApplication(ownApp, { ...personalOptions, canUpdate: false }),
    ).toBe(false);
    expect(canEditApplication(systemApp, personalOptions)).toBe(false);
    expect(canToggleApplicationStatus(ownApp, personalOptions)).toBe(true);
    expect(
      canEditApplication(sharedApp, {
        canUpdate: true,
        canManageTenant: true,
        orgContext: ORGANIZATION_CONTEXT,
        userId: 7,
      }),
    ).toBe(false);
    expect(
      canEditApplication(sharedApp, {
        canUpdate: true,
        canManageTenant: true,
        orgContext: ENTERPRISE_CONTEXT,
        userId: 7,
      }),
    ).toBe(true);
    expect(
      canDeleteApplication(ownApp, {
        canDelete: true,
        userId: 7,
        canManageTenant: false,
      }),
    ).toBe(true);
    expect(
      canDeleteApplication(ownApp, {
        canDelete: false,
        userId: 7,
        canManageTenant: false,
      }),
    ).toBe(false);
    expect(
      canDeleteApplication(systemApp, {
        canDelete: true,
        userId: 7,
        canManageTenant: false,
      }),
    ).toBe(false);
  });

  it('builds normalized application payloads without legacy visibility', () => {
    const appPayload = buildApplicationPayload(
      {
        appKey: ' demo ',
        name: ' Demo ',
        description: ' desc ',
        appType: APPLICATION_TYPE.EXTERNAL,
        entryMode: 'MICRO',
        entryUrl: ' https://app.example.com ',
        activeRule: ' /apps/demo ',
        ownerScope: RESOURCE_SCOPE.USER,
        remark: ' note ',
        config: ' {"a":1} ',
      },
      null,
    );
    expect(appPayload).toMatchObject({
      appKey: 'demo',
      name: 'Demo',
      description: 'desc',
      appType: APPLICATION_TYPE.EXTERNAL,
      entryMode: 'MICRO',
      entryUrl: 'https://app.example.com',
      activeRule: '/apps/demo',
      ownerScope: RESOURCE_SCOPE.USER,
      remark: 'note',
      config: '{"a":1}',
      sortOrder: 100,
      status: APPLICATION_STATUS.ACTIVE,
    });
    expect(appPayload).not.toHaveProperty('visibility');

    const sharedPayload = buildApplicationPayload({
      appKey: 'shared',
      name: 'Shared',
      ownerScope: RESOURCE_SCOPE.ENTERPRISE,
    });
    expect(sharedPayload.ownerScope).toBe(RESOURCE_SCOPE.ENTERPRISE);

    const fallbackPayload = buildApplicationPayload({
      appKey: 'fallback',
      name: 'Fallback',
      ownerScope: 'TENANT',
    });
    expect(fallbackPayload.ownerScope).toBe(RESOURCE_SCOPE.USER);

    const editPayload = buildApplicationPayload(
      {
        appKey: 'locked',
        name: 'Locked',
        ownerScope: RESOURCE_SCOPE.ENTERPRISE,
      },
      {
        id: 5,
        appKey: 'locked',
        appType: APPLICATION_TYPE.CUSTOM,
        ownerScope: RESOURCE_SCOPE.ENTERPRISE,
      },
    );
    expect(editPayload).not.toHaveProperty('visibility');
    expect(editPayload).not.toHaveProperty('ownerScope');

    const scenePayload = buildScenePayload(
      {
        sceneKey: ' chat ',
        name: ' Chat ',
        sceneType: 'CHAT',
        config: ' {} ',
      },
      { id: 5, applicationId: 1, sceneKey: 'locked-key' },
    );
    expect(scenePayload).toMatchObject({
      sceneKey: 'locked-key',
      name: 'Chat',
      sceneType: 'CHAT',
      config: '{}',
      sortOrder: 100,
      status: APPLICATION_STATUS.ACTIVE,
    });
  });

  it('generates valid JSON templates per scene type', () => {
    const chatTemplate = parseJsonObject(sceneConfigTemplate('CHAT'));
    expect(chatTemplate).toHaveProperty('welcomeKey');
    const pageTemplate = parseJsonObject(sceneConfigTemplate('PAGE'));
    expect(pageTemplate).toHaveProperty('schema');
    const periodicTemplate = parseJsonObject(sceneConfigTemplate('PERIODIC'));
    expect(periodicTemplate).toMatchObject({
      enabled: false,
      runMode: 'READ_ONLY',
    });
  });

  it('parses and serializes structured application config without losing unknown keys', () => {
    const parsed = parseApplicationConfig(
      JSON.stringify({
        apiBase: '/industry/insight',
        sceneId: 14,
        customFlag: true,
        mcp: {
          insight: {
            serverUrl: 'http://insight-api.example/mcp',
            serverType: 'http',
            authConfig: { mode: 'AS_USER' },
            description: 'Insight tools',
            customSpec: 'keep-me',
          },
        },
      }),
    );

    expect(parsed.invalid).toBeFalsy();
    expect(parsed.form).toEqual({
      apiBase: '/industry/insight',
      sceneId: 14,
      mcp: [
        {
          key: 'insight',
          serverUrl: 'http://insight-api.example/mcp',
          serverType: 'http',
          authMode: 'AS_USER',
        },
      ],
    });

    const serialized = serializeApplicationConfig(
      {
        ...parsed.form,
        mcp: [
          ...(parsed.form.mcp ?? []),
          {
            key: 'extra',
            serverUrl: 'http://extra.example/mcp',
            serverType: 'sse',
            authMode: 'NONE',
          },
        ],
      },
      parsed,
      { includeSceneId: true },
    );
    const output = JSON.parse(serialized);
    expect(output).toMatchObject({
      apiBase: '/industry/insight',
      sceneId: 14,
      customFlag: true,
      mcp: {
        insight: {
          serverUrl: 'http://insight-api.example/mcp',
          serverType: 'http',
          authConfig: { mode: 'AS_USER' },
          description: 'Insight tools',
          customSpec: 'keep-me',
        },
        extra: {
          serverUrl: 'http://extra.example/mcp',
          serverType: 'sse',
        },
      },
    });
  });

  it('marks malformed legacy application config as invalid', () => {
    const parsed = parseApplicationConfig('{bad');
    expect(parsed.invalid).toBe(true);
    expect(parsed.form).toEqual({ apiBase: '', sceneId: null, mcp: [] });
  });

  it('extracts uploaded icon file keys', () => {
    expect(iconFileKey('file:abc-123')).toBe('abc-123');
    expect(iconFileKey('file:  ')).toBeUndefined();
    expect(iconFileKey('FolderKanban')).toBeUndefined();
    expect(iconFileKey(undefined)).toBeUndefined();
  });
});
