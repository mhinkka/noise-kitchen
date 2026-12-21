import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { REPO_URL } from './src/buildInfo';
import { licenseText } from './tools/thirdPartyLicenses';
import { contentSecurityPolicy } from './tools/csp';

/** Runs a git command, or gives '' where git or the repository is missing. */
function git(args: string) {
  try { return execSync('git ' + args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}

/**
 * What the About dialog shows of this build: when it was built, and the git commit it
 * was built from, marked when the working tree had changes not yet committed.
 */
function buildInfo() {
  const commit = git('rev-parse HEAD') || process.env.GITHUB_SHA || '';
  return {
    time: new Date().toISOString(),
    commit,
    changed: commit !== '' && git('status --porcelain --untracked-files=no') !== '',
  };
}

export default defineConfig({
  // The policy comes after the single-file plugin, so that it hashes the scripts as inlined
  plugins: [react(), viteSingleFile(), contentSecurityPolicy()],
  define: { __BUILD__: JSON.stringify(buildInfo()), __LICENSES__: JSON.stringify(licenseText(import.meta.dirname, REPO_URL)) },
  // Everything is in one file, so there is nothing to load ahead
  build: { modulePreload: { polyfill: false } },
  // Characters beyond ASCII in the scripts are written as \u escapes, the same characters to the browser.
  // Some hosts refuse a page holding U+FFFD, which the Markdown libraries use as a literal.
  esbuild: { charset: 'ascii' },
});
