// How the tests are run. They run in Node, without the browser or the audio engine, and the build's single-file plugin is left out here.
// Loading the app's code takes longer than most tests do, so the test files share it: each thread loads it once, and tests/tidyUp.ts takes away what a file
// put on the global object. Files that change what the app's own code remembers (settings, stores read as they load, the modules installed) run alone, in
// processes, each with everything loaded afresh. Which is which is read from the files themselves, so a new test needs no listing. See decision 97.
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

/** What a file says that must run alone. */
const ALONE = /localStorage|sessionStorage|resetModules|vi\.(do)?[mM]ock|setSettings|registerModule|Date\.now = |Math\.random = /;

const files = readdirSync('tests', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.test.ts')).map(f => `tests/${f.replace(/\\/g, '/')}`);
const alone = files.filter(f => ALONE.test(readFileSync(f, 'utf8')));

/** The computer's threads, shared out between the two kinds of files, which run at the same time. */
const cpus = availableParallelism(), forks = Math.max(1, Math.floor(cpus / 4)), threads = Math.max(1, cpus - forks);

export default defineConfig({
  test: {
    environment: 'node',
    css: false,
    include: files,
    setupFiles: ['tests/tidyUp.ts'],
    pool: 'threads',
    poolMatchGlobs: alone.map((f): [string, 'forks'] => [`**/${f}`, 'forks']),
    poolOptions: { threads: { isolate: false, minThreads: threads, maxThreads: threads }, forks: { isolate: true, minForks: forks, maxForks: forks } },
  },
});
