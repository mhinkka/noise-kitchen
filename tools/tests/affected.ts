// Which test files a change can break: those that reach a changed file through what they import. `npm run test:changed` runs them (run.ts), so that a
// small change is checked in seconds. What tests read from disk instead of importing it is listed in READS.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';

/** Tests that read files instead of importing them, with what they read. */
const READS: readonly [test: string, of: RegExp][] = [
  ['tests/layers.test.ts', /^src\/.*\.tsx?$/],
  ['tests/themes.test.ts', /^src\/(styles\/|.*\.(tsx?|css)$)/],
  ['tests/core/songFeeds.test.ts', /^src\/modules\//],
  ['tests/csp.test.ts', /^(index\.html|tools\/csp\.ts|vite\.config\.ts)$/],
];
/** What all tests depend on: after a change of these, all are run. */
const ALL = /^(package(-lock)?\.json|tsconfig\.json|vitest\..*|tests\/tidyUp\.ts|tools\/tests\/.*)$/;

const slashed = (p: string) => p.replace(/\\/g, '/');
const under = (root: string, dir: string) => readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' }).map(f => `${dir}/${slashed(f)}`).filter(f => /\.tsx?$/.test(f));

/** What a file's text imports, without what is only a type: those are checked by the type check. */
export function importsIn(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  return [...code.matchAll(/(?:\b(import|export)\s+(type\s)?(?:[\w*\s{},$]*?\sfrom\s*)?|\bimport\s*\(\s*)['"](\.[^'"\n]+)['"]/g)]
    .filter(m => !m[2] && !/^(import|export)\s*\{(\s*type\s+[\w$]+(\s+as\s+[\w$]+)?\s*,?)+\}\s*from/.test(m[0])).map(m => m[3].replace(/\?.*$/, ''));
}

/** The files of the app and its tests, with what each imports. */
export class ImportGraph {
  readonly #importers = new Map<string, string[]>();
  readonly tests: readonly string[];

  constructor(root: string) {
    const files = ['src', 'tests', 'tools'].flatMap(d => under(root, d));
    this.tests = files.filter(f => /^tests\/.*\.test\.tsx?$/.test(f));
    for (const f of files) for (const to of importsIn(readFileSync(join(root, f), 'utf8'))) {
      const at = posix.normalize(posix.join(slashed(dirname(f)), to)), found = [at, `${at}.ts`, `${at}.tsx`, `${at}/index.ts`, `${at}/index.tsx`].find(p => /\.\w+$/.test(p) && existsSync(join(root, p)));
      if (found) this.#importers.set(found, [...this.#importers.get(found) ?? [], f]);
    }
  }

  /** The tests that a change of these files can break, in order. */
  affected(changed: readonly string[]): string[] {
    if (changed.some(f => ALL.test(f))) return [...this.tests];
    const reached = new Set(changed), next = [...changed];
    for (let f = next.pop(); f !== undefined; f = next.pop()) for (const by of this.#importers.get(f) ?? []) if (!reached.has(by)) { reached.add(by); next.push(by); }
    for (const [test, of] of READS) if (changed.some(f => of.test(f))) reached.add(test);
    return this.tests.filter(t => reached.has(t));
  }
}
