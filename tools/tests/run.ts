// Runs only the tests that what was changed can break: `npm run test:changed`, for use while working. What was changed is what git has not committed, or, with
// a commit or branch given (`npm run test:changed -- main~3`), also what was committed since then. All tests are run by `npm test`. Run by Node itself (22.18 or newer).
import { execFileSync, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { ImportGraph } from './affected.ts';

const root = resolve(import.meta.dirname, '../..');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

const since = process.argv[2] ?? 'HEAD';
if (since.startsWith('-')) { console.error('Give a commit or a branch, or nothing for what is not committed.'); process.exit(2); }
const changed = [...new Set([...git('diff', '--name-only', '--no-renames', '-z', since, '--'), ...git('ls-files', '--others', '--exclude-standard', '-z')])];
const graph = new ImportGraph(root), tests = graph.affected(changed), every = tests.length === graph.tests.length;
console.log(`${changed.length} file${changed.length === 1 ? '' : 's'} changed: ${tests.length ? `running ${every ? 'all' : `${tests.length} of`} ${graph.tests.length} test files` : 'no test depends on them'}.`);
if (tests.length) {
  const vitest = join(root, 'node_modules/vitest/vitest.mjs');
  process.exitCode = spawnSync(process.execPath, [vitest, 'run', ...(every ? [] : tests)], { cwd: root, stdio: 'inherit' }).status ?? 1;
}
