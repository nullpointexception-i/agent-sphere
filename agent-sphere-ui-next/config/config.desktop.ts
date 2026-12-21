import { defineConfig } from '@umijs/max';

/**
 * Desktop build: the Electron main process serves this bundle from `app://bundle/`,
 * so disable the dev proxy and write to a dedicated output directory.
 */
export default defineConfig({
  outputPath: 'dist-desktop',
  proxy: {},
});
