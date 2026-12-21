import { shouldFallbackToChatOnSessionError } from '@/features/chat/routeSession';

describe('session route fallback rules', () => {
  it('falls back when a console session route fails', () => {
    expect(
      shouldFallbackToChatOnSessionError({
        embeddedMode: false,
        routeSessionId: 42,
        sessionQueryFailed: true,
        tenantId: 2,
      }),
    ).toBe(true);
  });

  it('does not fall back for embedded chats, missing ids, or healthy queries', () => {
    expect(
      shouldFallbackToChatOnSessionError({
        embeddedMode: true,
        routeSessionId: 42,
        sessionQueryFailed: true,
        tenantId: 2,
      }),
    ).toBe(false);
    expect(
      shouldFallbackToChatOnSessionError({
        embeddedMode: false,
        routeSessionId: undefined,
        sessionQueryFailed: true,
        tenantId: 2,
      }),
    ).toBe(false);
    expect(
      shouldFallbackToChatOnSessionError({
        embeddedMode: false,
        routeSessionId: 42,
        sessionQueryFailed: false,
        tenantId: 2,
      }),
    ).toBe(false);
    expect(
      shouldFallbackToChatOnSessionError({
        embeddedMode: false,
        routeSessionId: 42,
        sessionQueryFailed: true,
        tenantId: 0,
      }),
    ).toBe(false);
  });
});
