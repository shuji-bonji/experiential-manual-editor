import { defineConfig } from 'vitest/config';

/**
 * CLI を 1 つの JavaScript（dist/emanual.js）にまとめる。
 * 操作の層（packages/ops）と Editor の src/lib は TypeScript のまま読むので、一緒にまとめる。
 * npm から入る依存（experiential-manual-model）と Node の組み込みモジュールは、まとめずに実行時に読む。
 */
export default defineConfig({
  build: {
    ssr: 'src/bin.ts',
    target: 'node20',
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: { entryFileNames: 'emanual.js', banner: '#!/usr/bin/env node' }
    }
  },
  ssr: {
    noExternal: ['@shuji-bonji/experiential-manual-ops']
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node'
  }
});
