// Builds the bench of the sounds that stand alone in a recording into dist/alone-trial.html, beside the app, whose own build removes it again:
//   npx vite build --config tools/aloneTrial/vite.config.ts
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(import.meta.dirname, '../../dist'), emptyOutDir: false, modulePreload: { polyfill: false }, target: 'esnext',
    rollupOptions: { input: resolve(import.meta.dirname, 'alone-trial.html') },
  },
  esbuild: { charset: 'ascii' },
});
