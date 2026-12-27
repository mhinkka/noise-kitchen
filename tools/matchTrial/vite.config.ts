// Builds the bench that matches instruments to sounds into dist/match-trial.html, beside the app, whose own build removes it again:
//   npx vite build --config tools/matchTrial/vite.config.ts
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(import.meta.dirname, '../../dist'), emptyOutDir: false, modulePreload: { polyfill: false }, target: 'esnext',
    rollupOptions: { input: resolve(import.meta.dirname, 'match-trial.html') },
  },
  esbuild: { charset: 'ascii' },
});
