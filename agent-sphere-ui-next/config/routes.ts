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
    path: '/instances',
    component: './instances/index',
    wrappers: [APP_WRAPPER],
  },
  {
    path: '/collab',
    component: './collab/index',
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
