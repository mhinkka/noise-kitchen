// Facts about this build of the app, stamped in by vite.config.ts when it is built.

/** The build's time (ISO 8601) and git commit; changed: built with uncommitted changes. */
export interface BuildInfo { time: string; commit: string; changed: boolean }

declare const __BUILD__: BuildInfo | undefined;
declare const __LICENSES__: string | undefined;
declare const __OFFLINE__: boolean | undefined;

/** This build. Outside a Vite build (the unit tests) it reads as unknown. */
export const BUILD: BuildInfo = typeof __BUILD__ !== 'undefined' ? __BUILD__ : { time: '', commit: '', changed: false };

/** The licences of the libraries in this build, as Markdown (tools/thirdPartyLicenses.ts). Empty outside a Vite build. */
export const LICENSES: string = typeof __LICENSES__ !== 'undefined' ? __LICENSES__ : '';

/** Whether this build has a service worker beside it, which keeps a copy for opening the app without a network (tools/offline.ts). */
export const HAS_WORKER: boolean = typeof __OFFLINE__ !== 'undefined' && __OFFLINE__;

/** The project's source code on GitHub. */
export const REPO_URL = 'https://github.com/mhinkka/noise-kitchen';
/** Where the app is published, on GitHub Pages. */
export const SITE_URL = 'https://mhinkka.github.io/noise-kitchen/';

/** The short form of the build's commit, as git shows it, with a mark for uncommitted changes. */
export const shortRevision = (b: BuildInfo = BUILD) => (b.commit ? b.commit.slice(0, 7) + (b.changed ? ' + local changes' : '') : 'unknown');
