// How the tests are run, in two groups. Loading the app's code takes longer than most tests do, so the test files that only call pure functions
// share it: each worker loads it once. Files that touch what all files of a worker would share (globals, storage, the app's settings, the modules
// installed) run alone, each with everything loaded afresh. Which is which is read from the files themselves, so a new test needs no listing.
import { readdirSync, readFileSync } from 'node:fs';
import { defineWorkspace } from 'vitest/config';

/** What a file says that must run alone. */
const ALONE = /globalThis|localStorage|sessionStorage|stubGlobal|resetModules|vi\.(do)?[mM]ock|fakeAudio|setSettings|registerModule|Date\.now = |Math\.random = /;

const files = readdirSync('tests', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.test.ts')).map(f => `tests/${f.replace(/\\/g, '/')}`);
const alone = files.filter(f => ALONE.test(readFileSync(f, 'utf8')));

/** A group of test files. Whether they share what is loaded goes by the kind of worker, set in vitest.config.ts: threads do, processes (forks) do not. */
const group = (name: string, include: string[], pool: 'threads' | 'forks') => ({ extends: './vitest.config.ts', test: { name, include, pool } });

export default defineWorkspace([group('shared', files.filter(f => !alone.includes(f)), 'threads'), group('alone', alone, 'forks')]);
