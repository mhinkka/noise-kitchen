// Which tests a change can break, as `npm run test:changed` finds them.
import { describe, expect, it } from 'vitest';
import { ImportGraph, importsIn } from '../../tools/tests/affected';

describe('what a file imports', () => {
  it('is found in every way of importing, but not where only types are', () => {
    expect(importsIn(`import { a } from './a';\nimport b, { type B } from "../b";\nimport './c';\nexport * from './d';\nexport { e } from './e';\nconst f = await import('./f');\nimport g from './g.md?raw';\nimport {\n  h,\n  i,\n} from './h';`))
      .toEqual(['./a', '../b', './c', './d', './e', './f', './g.md', './h']);
    expect(importsIn(`import type { A } from './a';\nimport { type B, type C } from './b';\nexport type { D } from './d';\n// import './e';\n/* import './f'; */\nimport React from 'react';`)).toEqual([]);
  });
});

describe('the tests a change can break', () => {
  const graph = new ImportGraph('.'), of = (...files: string[]) => graph.affected(files);
  it('are those that reach it, near or far', () => {
    expect(of('src/core/zip.ts')).toEqual(expect.arrayContaining(['tests/core/zip.test.ts', 'tests/core/backup.test.ts', 'tests/ui/download.test.ts']));
    expect(of('src/modules/vcf.ts')).toContain('tests/presets.test.ts');
    expect(of('README.md')).toContain('tests/core/pasted.test.ts');
    expect(of('tests/core/zip.test.ts')).toEqual(['tests/core/zip.test.ts']);
    expect(of('tests/audio/fakeAudio.ts')).toContain('tests/audio/sends.test.ts');
  });
  it('are few for most changes, and none for the docs', () => {
    expect(of('src/core/analysis/melody.ts')).not.toContain('tests/audio/sends.test.ts');
    expect(of('src/core/zip.ts').length).toBeLessThan(graph.tests.length / 4);
    expect(of('docs/decisions.md')).toEqual([]);
  });
  it('count what is read from disk, and are all after a change of how tests run', () => {
    expect(of('src/styles/01-base-toolbar.css')).toEqual(['tests/themes.test.ts']);
    expect(of('src/ui/toolbar.tsx')).toContain('tests/layers.test.ts');
    expect(of('package.json')).toEqual(graph.tests);
  });
});
