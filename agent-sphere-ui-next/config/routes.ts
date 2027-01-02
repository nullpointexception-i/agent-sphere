const APP_WRAPPER = '@/wrappers/AppWrapper';

export default [
  {
    path: '/user/login',
    component: './login/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/user/register',
    component: './login/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/chat-lite',
    component: './chat-lite/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/chat-lite/:sessionId',
    component: './chat-lite/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/chat',
    component: './chat/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/chat/:sessionId',
    component: './chat/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/account/devices',
    component: './account/devices/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/instances',
    component: './instances/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/documents',
    component: './documents/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/s/:shareToken',
    component: './documents/shared',
  },
  {
    path: '/tasks',
    component: './tasks/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/collab',
    component: './collab/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/collab/avatars/:agentId/training',
    component: './collab/training',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/collab/avatars/:agentId/activity',
    component: './collab/activity',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/collab/:conversationId',
    component: './collab/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/apps',
    component: './apps/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/apps/:appKey/scenes/:sceneId/chat',
    component: './apps/scene-chat',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/apps/:appKey/scenes/:sceneId/training',
    component: './apps/scene-training',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/apps/:appKey',
    component: './apps/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/workspace',
    component: './apps/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/popout',
    component: './popout/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/popout/:token',
    component: './popout/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/tenant-admin',
    component: './tenant-admin/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/platform-admin',
    component: './platform-admin/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/',
    redirect: '/chat',
  },
  {
    path: '*',
    component: './404/index',
    wrappers: [APP_WRAPPER],
  },
];
