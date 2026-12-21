import {
  getApiBase,
  getApiOrigin,
  getWebOrigin,
  isDesktop,
  resolveApiUrl,
  resolveWebUrl,
} from '@/utils/runtimeEnv';

function useRuntime(runtime?: Window['__AS_RUNTIME__']) {
  window.__AS_RUNTIME__ = runtime;
}

describe('runtime environment', () => {
  beforeEach(() => {
    useRuntime(undefined);
  });

  it('uses the web defaults without desktop runtime', () => {
    expect(isDesktop()).toBe(false);
    expect(getApiOrigin()).toBe('');
    expect(getApiBase()).toBe('/api/v1');
    expect(getWebOrigin()).toBe(window.location.origin);
    expect(resolveApiUrl('/api/v1/files/a')).toBe('/api/v1/files/a');
  });

  it('resolves the desktop API base and URLs from the runtime origin', () => {
    useRuntime({
      desktop: true,
      apiOrigin: 'https://as.example.com/',
      webOrigin: 'https://web.example.com/',
    });
    expect(isDesktop()).toBe(true);
    expect(getApiOrigin()).toBe('https://as.example.com');
    expect(getApiBase()).toBe('https://as.example.com/api/v1');
    expect(resolveApiUrl('/api/v1/files/a')).toBe(
      'https://as.example.com/api/v1/files/a',
    );
    expect(resolveApiUrl('https://other.example.com/x')).toBe(
      'https://other.example.com/x',
    );
    expect(resolveApiUrl('data:image/png;base64,AAAA')).toBe(
      'data:image/png;base64,AAAA',
    );
    expect(resolveWebUrl('/user/login')).toBe(
      'https://web.example.com/user/login',
    );
  });

  it('freezes API_BASE from the runtime at module load', () => {
    jest.resetModules();
    useRuntime({
      desktop: true,
      apiOrigin: 'https://as.example.com',
      webOrigin: 'https://web.example.com',
    });
    const desktopApi = require('@/constants/api');
    expect(desktopApi.API_BASE).toBe('https://as.example.com/api/v1');

    jest.resetModules();
    useRuntime(undefined);
    const webApi = require('@/constants/api');
    expect(webApi.API_BASE).toBe('/api/v1');
  });
});
