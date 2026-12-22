import {
  persistDesktopLocale,
  resolveInitialDesktopLocale,
} from '@/features/desktop/desktopLocale';

function setRuntime(runtime?: Window['__AS_RUNTIME__']) {
  window.__AS_RUNTIME__ = runtime;
}

function setBridge(bridge?: unknown) {
  (window as any).agentSphereDesktop = bridge;
}

describe('desktop locale synchronization', () => {
  beforeEach(() => {
    setRuntime(undefined);
    setBridge(undefined);
  });

  afterEach(() => {
    setRuntime(undefined);
    setBridge(undefined);
  });

  it('resolves the bootstrap locale only inside the desktop client', () => {
    expect(resolveInitialDesktopLocale()).toBeNull();

    setRuntime({ desktop: true, locale: 'en-US' });
    expect(resolveInitialDesktopLocale()).toBe('en-US');

    setRuntime({ desktop: true, locale: 'zh-CN' });
    expect(resolveInitialDesktopLocale()).toBe('zh-CN');

    setRuntime({ locale: 'en-US' });
    expect(resolveInitialDesktopLocale()).toBeNull();
  });

  it('persists a manual locale selection through the desktop bridge', async () => {
    const update = jest.fn(async () => ({}));
    setRuntime({ desktop: true, locale: 'zh-CN' });
    setBridge({ settings: { update } });

    await persistDesktopLocale('en-US');

    expect(update).toHaveBeenCalledWith({ language: 'en-US' });
  });

  it('does not touch desktop settings on the web', async () => {
    const update = jest.fn();
    setBridge({ settings: { update } });

    await persistDesktopLocale('en-US');

    expect(update).not.toHaveBeenCalled();
  });
});
