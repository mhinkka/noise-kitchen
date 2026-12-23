// Unit tests for the app's pure logic (patches, sub-patches, bypass, share links…). They run in
// Node, without the browser or the audio engine. The build's single-file plugin is left out here.
// Which files are run, and how, is in vitest.workspace.ts.
import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

/** The computer's threads, shared out between the two groups of tests, which run at the same time. */
const cpus = availableParallelism(), forks = Math.max(1, Math.floor(cpus / 3)), threads = Math.max(1, cpus - forks);

export default defineConfig({
  test: {
    environment: 'node',
    css: false,
    poolOptions: { threads: { isolate: false, minThreads: threads, maxThreads: threads }, forks: { isolate: true, minForks: forks, maxForks: forks } },
  },
});
