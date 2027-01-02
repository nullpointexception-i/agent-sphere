import {
  AUTH_SHOWCASE_SLIDES,
  clearRememberedLogin,
  providerInitial,
  readRememberedLogin,
  rememberedLoginStorageKey,
  resolveLoginRedirect,
  safeRedirect,
  writeRememberedLogin,
} from '../loginModel';

describe('login model', () => {
  it('keeps redirects on the same origin', () => {
    expect(safeRedirect('/chat/7')).toBe('/chat/7');
    expect(safeRedirect('//example.com')).toBe('/chat');
    expect(safeRedirect('https://example.com')).toBe('/chat');
    expect(safeRedirect(null)).toBe('/chat');
  });

  it('normalizes legacy minimal-chat redirects on desktop', () => {
    expect(resolveLoginRedirect('/chat-lite', true)).toBe('/chat');
    expect(resolveLoginRedirect('/chat-lite/7', true)).toBe('/chat/7');
    expect(resolveLoginRedirect('/chat/7', true)).toBe('/chat/7');
    expect(resolveLoginRedirect('//example.com', true)).toBe('/chat');
    expect(resolveLoginRedirect('/chat-lite', false)).toBe('/chat-lite');
  });

  it('builds a stable provider initial', () => {
    expect(providerInitial('Example SSO', 'example')).toBe('E');
    expect(providerInitial('', 'oidc')).toBe('O');
    expect(providerInitial(null, null)).toBe('?');
  });

  it('stores and clears remembered credentials per origin', () => {
    window.localStorage.clear();
    const key = rememberedLoginStorageKey('https://as.example.com/');
    expect(key).toBe(
      'agent-sphere-ui-next:remembered-login:https://as.example.com',
    );
    writeRememberedLogin(key, { username: 'alice', password: 'secret' });
    expect(readRememberedLogin(key)).toEqual({
      username: 'alice',
      password: 'secret',
    });
    clearRememberedLogin(key);
    expect(readRememberedLogin(key)).toBeNull();
    expect(
      readRememberedLogin(
        rememberedLoginStorageKey('https://other.example.com'),
      ),
    ).toBeNull();
  });

  it('defines unique slide and card keys with translation ids', () => {
    const slideKeys = AUTH_SHOWCASE_SLIDES.map((slide) => slide.key);
    const cardKeys = AUTH_SHOWCASE_SLIDES.flatMap((slide) =>
      slide.cards.map((card) => card.key),
    );
    expect(new Set(slideKeys).size).toBe(slideKeys.length);
    expect(new Set(cardKeys).size).toBe(cardKeys.length);
    for (const slide of AUTH_SHOWCASE_SLIDES) {
      expect(slide.titleId.startsWith('auth.')).toBe(true);
      expect(slide.cards.length).toBeGreaterThan(0);
      for (const card of slide.cards) {
        expect(card.titleId.startsWith('auth.')).toBe(true);
        expect(card.icons.length).toBeGreaterThan(0);
      }
    }
  });
});
