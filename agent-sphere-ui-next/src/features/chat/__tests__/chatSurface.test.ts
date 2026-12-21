import {
  buildChatSurfacePath,
  buildSessionPath,
  CHAT_SURFACE_BASE_PATH,
  normalizeChatBasePath,
} from '@/features/chat/chatSurface';

describe('chatSurface', () => {
  it('exposes console and minimal base paths', () => {
    expect(CHAT_SURFACE_BASE_PATH.console).toBe('/chat');
    expect(CHAT_SURFACE_BASE_PATH.minimal).toBe('/chat-lite');
  });

  it('normalizes base paths with missing leading or trailing slashes', () => {
    expect(normalizeChatBasePath('chat-lite/')).toBe('/chat-lite');
    expect(normalizeChatBasePath('/')).toBe('/');
    expect(normalizeChatBasePath('')).toBe('/chat');
    expect(normalizeChatBasePath(null)).toBe('/chat');
  });

  it('builds session paths with and without session ids', () => {
    expect(buildSessionPath('/chat-lite', 42)).toBe('/chat-lite/42');
    expect(buildSessionPath('/chat-lite/', '42')).toBe('/chat-lite/42');
    expect(buildSessionPath('/chat-lite', null)).toBe('/chat-lite');
    expect(buildSessionPath('/chat-lite', '')).toBe('/chat-lite');
  });

  it('switches surfaces while keeping the session id', () => {
    expect(buildChatSurfacePath('console', 42)).toBe('/chat/42');
    expect(buildChatSurfacePath('minimal', 42)).toBe('/chat-lite/42');
    expect(buildChatSurfacePath('console')).toBe('/chat');
    expect(buildChatSurfacePath('minimal', undefined)).toBe('/chat-lite');
  });
});
