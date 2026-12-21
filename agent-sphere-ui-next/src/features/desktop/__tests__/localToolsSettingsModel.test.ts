import {
  BYTES_PER_MB,
  LOCAL_TOOLS_DEFAULTS,
  toLocalToolsFormValues,
  toLocalToolsPatch,
} from '@/features/desktop/localToolsSettingsModel';

describe('local tools settings model', () => {
  it('fills defaults when settings are missing', () => {
    const values = toLocalToolsFormValues(null);
    expect(values.enabled).toBe(false);
    expect(values.shellEnabled).toBe(false);
    expect(values.timeoutSec).toBe(LOCAL_TOOLS_DEFAULTS.timeoutSec);
    expect(values.artifactTtlHours).toBe(LOCAL_TOOLS_DEFAULTS.artifactTtlHours);
    expect(values.maxArtifacts).toBe(LOCAL_TOOLS_DEFAULTS.maxArtifacts);
    expect(values.maxArtifactMb).toBe(LOCAL_TOOLS_DEFAULTS.maxArtifactMb);
    expect(values.rateLimitPerMinute).toBe(
      LOCAL_TOOLS_DEFAULTS.rateLimitPerMinute,
    );
    expect(values.maxConcurrentJobs).toBe(
      LOCAL_TOOLS_DEFAULTS.maxConcurrentJobs,
    );
  });

  it('converts stored byte limits to megabytes and back', () => {
    const values = toLocalToolsFormValues({
      serverUrl: 'https://as.example.com',
      webOrigin: 'https://as.example.com',
      deviceKey: 'device-key',
      runtimeName: 'runtime',
      deviceName: 'My computer',
      language: 'system',
      localTools: {
        enabled: true,
        shellEnabled: true,
        maxArtifactBytes: 64 * BYTES_PER_MB,
        allowedCommands: ['node'],
      },
    });
    expect(values.maxArtifactMb).toBe(64);
    expect(values.deviceName).toBe('My computer');

    const patch = toLocalToolsPatch(values);
    expect(patch.localTools.maxArtifactBytes).toBe(64 * BYTES_PER_MB);
    expect(patch.localTools.allowedCommands).toEqual(['node']);
    expect(patch.deviceName).toBe('My computer');
  });

  it('trims whitespace and clamps the minimum artifact size', () => {
    const patch = toLocalToolsPatch({
      deviceName: '  Studio  ',
      enabled: true,
      shellEnabled: false,
      computerEnabled: true,
      mediaEnabled: false,
      workspaceRoot: '  /tmp/ws  ',
      minimaxApiBase: '  https://api.example.com ',
      maxArtifactMb: 0,
    });
    expect(patch.deviceName).toBe('Studio');
    expect(patch.localTools.workspaceRoot).toBe('/tmp/ws');
    expect(patch.localTools.minimaxApiBase).toBe('https://api.example.com');
    expect(patch.localTools.maxArtifactBytes).toBe(BYTES_PER_MB);
  });

  it('omits an empty device name from the settings patch', () => {
    const patch = toLocalToolsPatch({
      deviceName: '   ',
      enabled: false,
      shellEnabled: false,
      computerEnabled: false,
      mediaEnabled: false,
    });
    expect(patch.deviceName).toBeUndefined();
    expect(patch.localTools.enabled).toBe(false);
  });
});
