import { APPLICATION_STATUS, APPLICATION_TYPE } from '@/constants/status';
import {
  APPLICATION_VISIBILITY,
  applicationTypeLabelKey,
  buildApplicationPayload,
  buildScenePayload,
  canDeleteApplication,
  canEditApplication,
  canToggleApplicationStatus,
  canWriteApplication,
  entryModeLabelKey,
  isValidConfigJson,
  nextToggleStatus,
  parseJsonObject,
  runStatusLabelKey,
  sceneConfigTemplate,
  sceneTypeLabelKey,
  statusValueLabelKey,
  visibilityLabelKey,
} from '@/features/applications/model';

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
    expect(visibilityLabelKey(APPLICATION_VISIBILITY.TENANT)).toBe(
      'apps.visibilityValue.TENANT',
    );
    expect(entryModeLabelKey('NEW_TAB')).toBe('apps.entryModeValue.NEW_TAB');
    expect(statusValueLabelKey(APPLICATION_STATUS.ACTIVE)).toBe(
      'apps.statusValue.ACTIVE',
    );
    expect(statusValueLabelKey(undefined)).toBe('apps.statusValue.UNKNOWN');
  });

  it('toggles application status and enforces write restrictions', () => {
    expect(nextToggleStatus(APPLICATION_STATUS.ACTIVE)).toBe(
      APPLICATION_STATUS.DISABLED,
    );
    expect(nextToggleStatus(APPLICATION_STATUS.DISABLED)).toBe(
      APPLICATION_STATUS.ACTIVE,
    );
    const systemApp = {
      id: 1,
      appKey: 'system-a',
      appType: APPLICATION_TYPE.SYSTEM,
    };
    const ownPrivateApp = {
      id: 2,
      appKey: 'mine',
      appType: APPLICATION_TYPE.CUSTOM,
      visibility: APPLICATION_VISIBILITY.PRIVATE,
      ownerUserId: 7,
    };
    const tenantApp = {
      ...ownPrivateApp,
      id: 3,
      visibility: APPLICATION_VISIBILITY.TENANT,
    };
    expect(
      canWriteApplication(ownPrivateApp, { userId: 7, canManageTenant: false }),
    ).toBe(true);
    expect(
      canWriteApplication(ownPrivateApp, { userId: 8, canManageTenant: false }),
    ).toBe(false);
    expect(
      canWriteApplication(systemApp, { userId: 7, canManageTenant: true }),
    ).toBe(false);
    expect(
      canEditApplication(ownPrivateApp, {
        canUpdate: true,
        canManageTenant: false,
        userId: 7,
      }),
    ).toBe(true);
    expect(
      canEditApplication(tenantApp, {
        canUpdate: true,
        canManageTenant: false,
        userId: 7,
      }),
    ).toBe(false);
    expect(
      canEditApplication(tenantApp, {
        canUpdate: true,
        canManageTenant: true,
        userId: 7,
      }),
    ).toBe(true);
    expect(
      canToggleApplicationStatus(systemApp, {
        canUpdate: true,
        canManageTenant: true,
        userId: 7,
      }),
    ).toBe(false);
    expect(canDeleteApplication(systemApp, true)).toBe(false);
    expect(canDeleteApplication(ownPrivateApp, true)).toBe(true);
    expect(canDeleteApplication(ownPrivateApp, false)).toBe(false);
  });

  it('builds normalized application and scene payloads', () => {
    const appPayload = buildApplicationPayload(
      {
        appKey: ' demo ',
        name: ' Demo ',
        description: ' desc ',
        appType: APPLICATION_TYPE.EXTERNAL,
        entryMode: 'MICRO',
        entryUrl: ' https://app.example.com ',
        activeRule: ' /apps/demo ',
        visibility: APPLICATION_VISIBILITY.PRIVATE,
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
      remark: 'note',
      config: '{"a":1}',
      sortOrder: 100,
      status: APPLICATION_STATUS.ACTIVE,
    });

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
});
