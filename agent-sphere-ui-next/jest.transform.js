const esbuild = require('esbuild');

module.exports = {
  process(sourceText, sourcePath) {
    const result = esbuild.transformSync(sourceText, {
      loader: sourcePath.endsWith('.tsx')
        ? 'tsx'
        : sourcePath.endsWith('.ts')
          ? 'ts'
          : 'js',
      format: 'cjs',
      target: 'node20',
      jsx: 'automatic',
      sourcefile: sourcePath,
      sourcemap: 'inline',
    });
    return { code: result.code };
  },
};
