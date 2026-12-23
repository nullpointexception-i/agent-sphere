export const ROUTES = {
  LOGIN: '/user/login',
  REGISTER: '/user/register',
  CHAT: '/chat',
  CHAT_DETAIL: (sessionId: string | number) => `/chat/${sessionId}`,
  CHAT_LITE: '/chat-lite',
  CHAT_LITE_DETAIL: (sessionId: string | number) => `/chat-lite/${sessionId}`,
  INSTANCES: '/instances',
  DOCUMENTS: '/documents',
  DOCUMENT_SHARE_PREFIX: '/s/',
  DOCUMENT_SHARE: (shareToken: string) => `/s/${shareToken}`,
  TASKS: '/tasks',
  COLLAB: '/collab',
  COLLAB_DETAIL: (conversationId: string | number) =>
    `/collab/${conversationId}`,
  APPS: '/apps',
  APP_DETAIL: (appKey: string | number) => `/apps/${appKey}`,
  APP_SCENE_CHAT: (appKey: string | number, sceneId: string | number) =>
    `/apps/${appKey}/scenes/${sceneId}/chat`,
  APP_SCENE_TRAINING: (appKey: string | number, sceneId: string | number) =>
    `/apps/${appKey}/scenes/${sceneId}/training`,
  AVATAR_TRAINING: (agentId: string | number) =>
    `/collab/avatars/${agentId}/training`,
  AVATAR_ACTIVITY: (agentId: string | number) =>
    `/collab/avatars/${agentId}/activity`,
  COLLAB_AVATAR: (agentId: string | number) =>
    `/collab?tab=avatars&agentId=${agentId}`,
  TENANT_ADMIN: '/tenant-admin',
  PLATFORM_ADMIN: '/platform-admin',
  DESKTOP_STATUS: '/account/desktop-status',
} as const;

export const TOP_NAV_ITEMS = [
  {
    key: 'chat',
    path: ROUTES.CHAT,
    labelId: 'nav.chat',
    icon: 'MessageOutlined',
  },
  {
    key: 'apps',
    path: ROUTES.APPS,
    labelId: 'nav.apps',
    icon: 'AppstoreOutlined',
  },
  {
    key: 'collab',
    path: ROUTES.COLLAB,
    labelId: 'nav.collab',
    icon: 'TeamOutlined',
  },
] as const;

export const PUBLIC_PATHS = [
  ROUTES.LOGIN,
  ROUTES.REGISTER,
  ROUTES.DOCUMENT_SHARE_PREFIX,
] as const;
