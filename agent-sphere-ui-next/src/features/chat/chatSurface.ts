export type ChatSurface = 'console' | 'minimal';

export const CHAT_SURFACE_BASE_PATH: Record<ChatSurface, string> = {
  console: '/chat',
  minimal: '/chat-lite',
};

export function normalizeChatBasePath(basePath?: string | null): string {
  const trimmed = (basePath ?? '').trim();
  if (!trimmed) return CHAT_SURFACE_BASE_PATH.console;
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : withLeading;
}

/** Builds a chat route from a surface base path and optional session id. */
export function buildSessionPath(
  basePath: string,
  sessionId?: number | string | null,
): string {
  const normalized = normalizeChatBasePath(basePath);
  const id = sessionId == null ? '' : String(sessionId).trim();
  return id ? `${normalized}/${id}` : normalized;
}

/** Builds the route of the target chat surface while keeping the current session. */
export function buildChatSurfacePath(
  surface: ChatSurface,
  sessionId?: number | string | null,
): string {
  return buildSessionPath(CHAT_SURFACE_BASE_PATH[surface], sessionId);
}
