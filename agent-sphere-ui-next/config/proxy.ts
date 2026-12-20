export default {
  dev: {
    '/api/': {
      target: process.env.API_PROXY_TARGET || 'https://as.buukle.top',
      changeOrigin: true,
      onProxyReq: (proxyReq: any, req: any) => {
        if (req.url?.includes('/stream')) {
          proxyReq.removeHeader('accept-encoding');
          proxyReq.removeHeader('Accept-Encoding');
          proxyReq.setHeader('Accept-Encoding', 'identity');
        }
      },
      onProxyRes: (_proxyRes: any, req: any, res: any) => {
        if (req.url?.includes('/stream')) {
          res.setHeader('Cache-Control', 'no-transform');
        }
      },
    },
    '/industry/insight': {
      target: process.env.INSIGHT_PROXY_TARGET || 'http://localhost:8082',
      changeOrigin: true,
      pathRewrite: { '^/industry/insight': '' },
    },
  },
};
