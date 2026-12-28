// What lets the built app be installed and opened without a network: the manifest, which tells a browser its name and icons, and the service
// worker (src/worker/), built into a file of its own. For the build that is put on a web server, not for the claude.ai artifact. See decision 105.
import { build, type Plugin } from 'vite';
import { APP_NAME, SLOGAN } from '../src/ui/slogan';

/** The service worker's file, beside the page. ui/offlineApp.ts asks for it by this name. */
export const WORKER_FILE = 'sw.js';
/** The manifest's file. */
export const MANIFEST_FILE = 'manifest.webmanifest';

/** The manifest. Addresses are relative to it, so the app can be put in any folder of any site. */
export const MANIFEST = {
  name: APP_NAME, short_name: APP_NAME,
  description: `${APP_NAME}: ${SLOGAN}. A modular synthesizer and a music studio in one.`,
  start_url: './', scope: './', display: 'standalone', background_color: '#121214', theme_color: '#1b1c1f',
  categories: ['music'],
  icons: [192, 512].flatMap(size => ['any', 'maskable'].map(purpose => ({ src: `icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose }))),
};

/** The service worker as one plain script. */
async function workerCode(root: string): Promise<string> {
  const out = await build({
    configFile: false, root, publicDir: false, logLevel: 'error',
    build: { write: false, lib: { entry: 'src/worker/serviceWorker.ts', formats: ['iife'], name: 'offline', fileName: () => WORKER_FILE } },
  });
  for (const part of [out].flat()) if ('output' in part) return part.output[0].code;
  throw new Error('The service worker was not built.');
}

/** The Vite plugin that adds both to a build, and the link to the manifest to its page. */
export function offlineApp(): Plugin {
  let root = '.';
  return {
    name: 'noise-kitchen-offline',
    apply: 'build',
    configResolved(c) { root = c.root; },
    transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'manifest', href: MANIFEST_FILE }, injectTo: 'head' }],
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: WORKER_FILE, source: await workerCode(root) });
      this.emitFile({ type: 'asset', fileName: MANIFEST_FILE, source: JSON.stringify(MANIFEST, null, 2) });
    },
  };
}
