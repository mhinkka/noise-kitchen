// Builds the listening page of painted pitch into dist/bend-trial.html, beside the app, whose own build removes it again:
//   npx vite build --config tools/bendTrial/vite.config.ts
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(import.meta.dirname, '../../dist'), emptyOutDir: false, modulePreload: { polyfill: false },
    rollupOptions: { input: resolve(import.meta.dirname, 'bend-trial.html') },
  },
  esbuild: { charset: 'ascii' },
});
