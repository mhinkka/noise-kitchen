import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { REPO_URL } from './src/buildInfo';
import { licenseText } from './tools/thirdPartyLicenses';
import { contentSecurityPolicy } from './tools/csp';
import { offlineApp } from './tools/offline';
import { startTheme } from './tools/startTheme';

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

/**
 * The build for GitHub Pages carries the app's own Content Security Policy (decision 46). The build for the claude.ai artifact
 * (`--mode artifact`, into dist-artifact) carries none: claude.ai runs the page under its own, stricter policy, and ours would refuse the
 * runtime that lets the assistant use the user's Claude plan (decision 55). Nor has it a service worker or a manifest, which only work beside the page
 * on a server of its own (decision 105).
 */
export default defineConfig(({ mode, command }) => ({
  // The policy comes after the single-file plugin, so that it hashes the scripts as inlined
  plugins: [react(), startTheme(), viteSingleFile(), ...(mode === 'artifact' ? [] : [offlineApp(), contentSecurityPolicy()])],
  define: { __OFFLINE__: JSON.stringify(command === 'build' && mode !== 'artifact'), __BUILD__: JSON.stringify(buildInfo()), __LICENSES__: JSON.stringify(licenseText(import.meta.dirname, REPO_URL)) },
  // Everything is in one file, so there is nothing to load ahead
  build: { modulePreload: { polyfill: false }, ...(mode === 'artifact' ? { outDir: 'dist-artifact' } : {}) },
  // Characters beyond ASCII in the scripts are written as \u escapes, the same characters to the browser.
  // Some hosts refuse a page holding U+FFFD, which the Markdown libraries use as a literal.
  esbuild: { charset: 'ascii' },
}));
