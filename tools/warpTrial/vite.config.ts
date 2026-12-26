// Builds the listening page of WAVE’s warps and unison into dist/warp-trial.html, beside the app, whose own build removes it again:
//   npx vite build --config tools/warpTrial/vite.config.ts
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(import.meta.dirname, '../../dist'), emptyOutDir: false, modulePreload: { polyfill: false },
    rollupOptions: { input: resolve(import.meta.dirname, 'warp-trial.html') },
  },
  esbuild: { charset: 'ascii' },
});
