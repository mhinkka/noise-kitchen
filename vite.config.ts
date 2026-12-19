import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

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
  plugins: [react(), viteSingleFile()],
  define: { __BUILD__: JSON.stringify(buildInfo()) },
});
