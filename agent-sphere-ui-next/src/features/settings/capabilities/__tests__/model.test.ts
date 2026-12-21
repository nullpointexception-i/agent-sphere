import {
  CAPABILITY_STATUS,
  CAPABILITY_TYPE,
  HUB_SCOPE_KINDS,
  RESOURCE_SCOPE,
} from '@/constants/status';
import {
  buildCapabilityPayload,
  buildSkillDefinition,
  capabilityPublishStatePrefix,
  capabilityPublishStateQueryKey,
  getCapabilityPublishMeta,
  getHubScopeLabelKey,
  getPublishStateView,
  isPlatformAdminContext,
  nextCapabilityStatus,
  parseSkillDefinition,
  parseToolArgs,
  resolvePublishTargets,
  supportsAutoUpdateToggle,
  supportsPublish,
  supportsStatusToggle,
} from '@/features/settings/capabilities/model';

describe('capabilities publish scope model', () => {
  it('offers only ENTERPRISE to ordinary enterprise and organization users', () => {
    expect(
      resolvePublishTargets({ isPlatform: false, isPlatformAdmin: false }),
    ).toEqual([RESOURCE_SCOPE.ENTERPRISE]);
    expect(
      resolvePublishTargets({ isPlatform: false, isPlatformAdmin: false }),
    ).not.toContain(RESOURCE_SCOPE.ORGANIZATION);
  });

  it('offers PLATFORM only to platform administrators', () => {
    expect(
      resolvePublishTargets({ isPlatform: true, isPlatformAdmin: false }),
    ).toEqual([]);
    expect(
      resolvePublishTargets({ isPlatform: true, isPlatformAdmin: true }),
    ).toEqual([RESOURCE_SCOPE.PLATFORM]);
    expect(
      resolvePublishTargets({ isPlatform: false, isPlatformAdmin: true }),
    ).toEqual([RESOURCE_SCOPE.ENTERPRISE, RESOURCE_SCOPE.PLATFORM]);
  });

  it('uses only the two supported hub scope kinds', () => {
    expect(HUB_SCOPE_KINDS).toEqual([
      RESOURCE_SCOPE.PLATFORM,
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(getHubScopeLabelKey(RESOURCE_SCOPE.PLATFORM)).toBe(
      'hub.scope.PLATFORM',
    );
    expect(getHubScopeLabelKey(RESOURCE_SCOPE.ENTERPRISE)).toBe(
      'hub.scope.ENTERPRISE',
    );
    expect(getHubScopeLabelKey(RESOURCE_SCOPE.ORGANIZATION)).toBe(
      'resources.scope.UNKNOWN',
    );
  });

  it('detects platform admin context like the backend policy', () => {
    expect(
      isPlatformAdminContext({
        superAdmin: true,
        isPlatformTenant: false,
        hasPublishPermission: false,
      }),
    ).toBe(true);
    expect(
      isPlatformAdminContext({
        superAdmin: false,
        isPlatformTenant: true,
        hasPublishPermission: true,
      }),
    ).toBe(true);
    expect(
      isPlatformAdminContext({
        superAdmin: false,
        isPlatformTenant: true,
        hasPublishPermission: false,
      }),
    ).toBe(false);
    expect(
      isPlatformAdminContext({
        superAdmin: false,
        isPlatformTenant: false,
        hasPublishPermission: true,
      }),
    ).toBe(false);
  });
});

describe('capability publish state model', () => {
  it('classifies a local CLI without hub fields as local only', () => {
    const meta = getCapabilityPublishMeta(CAPABILITY_TYPE.CLI, { id: 1 });
    expect(meta.isInstalledCopy).toBe(false);
    expect(meta.isPublishedByMe).toBe(false);
    expect(getPublishStateView(meta).status).toBe('local');
  });

  it('classifies an own published CLI and detects pending changes', () => {
    const published = getCapabilityPublishMeta(CAPABILITY_TYPE.CLI, {
      id: 1,
      hubCliId: 10,
      hubVersion: 2,
      publishedVersion: 3,
      hasUnpublished: false,
    });
    expect(published.isPublishedByMe).toBe(true);
    expect(published.isInstalledCopy).toBe(false);
    expect(getPublishStateView(published)).toMatchObject({
      status: 'published',
      hubVersion: 2,
    });

    const outdated = getCapabilityPublishMeta(CAPABILITY_TYPE.CLI, {
      id: 1,
      hubCliId: 10,
      hubVersion: 2,
      hasUnpublished: true,
    });
    expect(getPublishStateView(outdated).status).toBe('outdated');
  });

  it('classifies hub-installed copies for MCP, Skill, and CLI', () => {
    const cliCopy = getCapabilityPublishMeta(CAPABILITY_TYPE.CLI, {
      id: 1,
      hubCliId: 99,
      originVersion: 2,
      autoUpdate: true,
    });
    expect(cliCopy.isInstalledCopy).toBe(true);
    expect(cliCopy.isPublishedByMe).toBe(false);
    expect(cliCopy.autoUpdate).toBe(true);
    expect(getPublishStateView(cliCopy).status).toBe('installed');

    const skillCopy = getCapabilityPublishMeta(CAPABILITY_TYPE.SKILL, {
      id: 2,
      originSkillId: 88,
    });
    expect(skillCopy.isInstalledCopy).toBe(true);

    const mcpCopy = getCapabilityPublishMeta(CAPABILITY_TYPE.MCP, {
      id: 3,
      hubMcpId: 77,
      originVersion: 1,
    });
    expect(mcpCopy.isInstalledCopy).toBe(true);
    expect(mcpCopy.isPublishedByMe).toBe(false);
  });

  it('uses publish-state payload over stale row fields when available', () => {
    const meta = getCapabilityPublishMeta(CAPABILITY_TYPE.SKILL, {
      id: 5,
      hubSkillId: 11,
      hubVersion: 1,
      hasUnpublished: true,
    });
    const view = getPublishStateView(meta, {
      published: true,
      hubVersion: 4,
      hasUnpublished: false,
      scopeKind: RESOURCE_SCOPE.ENTERPRISE,
    });
    expect(view).toEqual({
      status: 'published',
      hubVersion: 4,
      scopeKind: RESOURCE_SCOPE.ENTERPRISE,
    });
  });

  it('scopes publish-state query keys by tenant and type', () => {
    expect(capabilityPublishStateQueryKey(7, CAPABILITY_TYPE.CLI, 3)).toEqual([
      'tenant',
      7,
      'capability-publish-state',
      CAPABILITY_TYPE.CLI,
      3,
    ]);
    expect(capabilityPublishStatePrefix(7)).toEqual([
      'tenant',
      7,
      'capability-publish-state',
    ]);
  });
});

describe('capability forms and helpers', () => {
  it('builds MCP payloads without empty optional secrets', () => {
    const result = buildCapabilityPayload(CAPABILITY_TYPE.MCP, {
      name: 'Docs MCP',
      serverUrl: 'https://mcp.example.com/sse',
      serverType: 'http',
      authConfig: '',
      compressEnabled: true,
      accessMode: 'READ',
      securityLevel: 'L1',
      approvalScope: 'ONCE',
      description: '',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload).toMatchObject({
        name: 'Docs MCP',
        description: undefined,
        authConfig: undefined,
        compressEnabled: true,
      });
    }
  });

  it('parses and builds skill definitions and rejects invalid JSON', () => {
    const definition = buildSkillDefinition({
      promptTemplate: 'Summarize',
      parameters: '{"topic":"news"}',
    });
    expect(definition).not.toBeNull();
    expect(parseSkillDefinition(definition as string)).toEqual({
      promptTemplate: 'Summarize',
      parameters: '{\n  "topic": "news"\n}',
    });
    expect(
      buildCapabilityPayload(CAPABILITY_TYPE.SKILL, {
        name: 'Skill',
        promptTemplate: 'x',
        parameters: '{bad',
      }),
    ).toEqual({ ok: false, error: 'invalid_json' });
    expect(parseSkillDefinition('plain text')).toEqual({
      promptTemplate: 'plain text',
      parameters: '',
    });
  });

  it('builds CLI payloads and omits an empty param schema', () => {
    const result = buildCapabilityPayload(CAPABILITY_TYPE.CLI, {
      name: 'Git status',
      commandTemplate: 'git status',
      workingDir: '/workspace',
      paramSchema: '',
      compressEnabled: false,
      accessMode: 'READ',
      securityLevel: 'L1',
      approvalScope: 'ONCE',
    });
    expect(result).toEqual({
      ok: true,
      payload: {
        name: 'Git status',
        commandTemplate: 'git status',
        workingDir: '/workspace',
        paramSchema: undefined,
        compressEnabled: false,
        accessMode: 'READ',
        securityLevel: 'L1',
        approvalScope: 'ONCE',
      },
    });
  });

  it('validates tool arguments as JSON objects', () => {
    expect(parseToolArgs('')).toEqual({});
    expect(parseToolArgs('{"a":1}')).toEqual({ a: 1 });
    expect(parseToolArgs('[1,2]')).toBeNull();
    expect(parseToolArgs('{bad')).toBeNull();
  });

  it('toggles capability status and exposes type capabilities', () => {
    expect(nextCapabilityStatus(CAPABILITY_STATUS.ENABLED)).toBe(
      CAPABILITY_STATUS.DISABLED,
    );
    expect(nextCapabilityStatus(CAPABILITY_STATUS.DISABLED)).toBe(
      CAPABILITY_STATUS.ENABLED,
    );
    expect(supportsPublish(CAPABILITY_TYPE.MCP)).toBe(true);
    expect(supportsPublish(CAPABILITY_TYPE.BUILTIN)).toBe(false);
    expect(supportsStatusToggle(CAPABILITY_TYPE.SKILL)).toBe(true);
    expect(supportsStatusToggle(CAPABILITY_TYPE.CLI)).toBe(true);
    expect(supportsStatusToggle(CAPABILITY_TYPE.MCP)).toBe(false);
    expect(supportsAutoUpdateToggle(CAPABILITY_TYPE.MCP)).toBe(true);
    expect(supportsAutoUpdateToggle(CAPABILITY_TYPE.CLI)).toBe(true);
  });
});
