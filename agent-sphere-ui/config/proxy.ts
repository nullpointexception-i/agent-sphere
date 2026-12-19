export default {
  dev: {
    '/api/': {
      // Env override lets the UI run against a remote backend without editing
      // this file; the default stays the local Spring Boot port.
      target: process.env.API_PROXY_TARGET || 'http://localhost:8080',
      changeOrigin: true,
      onProxyReq: (proxyReq: any, req: any) => {
        if (req.url?.includes('/stream')) {
          proxyReq.removeHeader('accept-encoding');
          proxyReq.removeHeader('Accept-Encoding');
          proxyReq.setHeader('Accept-Encoding', 'identity');
        }
      },
      onProxyRes: (proxyRes: any, _req: any, res: any) => {
        if (_req.url?.includes('/stream')) {
          res.setHeader('Cache-Control', 'no-transform');
        }
      },
    },
    // External industry apps are served by their own ingress path in the
    // cluster; in local development proxy that path to the insight API.
    '/industry/insight': {
      target: process.env.INSIGHT_PROXY_TARGET || 'http://localhost:8082',
      changeOrigin: true,
      pathRewrite: { '^/industry/insight': '' },
    },
    // The insight micro-app entry (qiankun) is served by the insight UI dev
    // server under the same /apps/insight base as the cluster ingress. Without
    // this rule the dev history fallback serves the admin shell index.html and
    // qiankun fails with "You need to export lifecycle functions".
    '/apps/insight': {
      target: process.env.INSIGHT_UI_PROXY_TARGET || 'http://localhost:8001',
      changeOrigin: true,
    },
  },
  test: {
    '/api/': {
      target: 'https://pro-api.ant-design-demo.workers.dev',
      changeOrigin: true,
    },
  },
  pre: {
    '/api/': {
      target: 'your pre url',
      changeOrigin: true,
    },
  },
};
