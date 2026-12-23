// Keeps the engine apart from the UI: the rules, the sound, the modules and the assistant's tools must also work where there is no page, as
// in a program run by Node. Nothing of them may import React or anything of ui/, not even a type. See decision 96.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../src');
const slashed = (p: string) => p.replace(/\\/g, '/');

/** The code files of src, by their path in it. */
const files = (readdirSync(SRC, { recursive: true }) as string[]).map(slashed).filter(f => /\.tsx?$/.test(f));

/** The UI: what draws the page, and what starts it. Everything else is the engine. */
const isUi = (f: string) => /^(ui\/|App\b|main\b)/.test(f);

/** What a file imports: of src by its path there, of a package by its name. */
function importsOf(f: string): string[] {
  const text = readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  return [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"\n]+)['"]/g)].map(m => m[1])
    .map(s => (s.startsWith('.') ? slashed(relative(SRC, resolve(SRC, dirname(f), s))) : s));
}

/** Which files of a folder import what they should not. */
const wrong = (of: (f: string) => boolean, bad: (to: string) => boolean) => files.filter(of).flatMap(f => importsOf(f).filter(bad).map(to => `${f} imports ${to}`));

describe('the parts of the app', () => {
  it('are found, with what they import', () => {
    expect(files.length).toBeGreaterThan(300);
    expect(importsOf('ui/panels/vcf.tsx')).toEqual(expect.arrayContaining(['ui/controls']));
    expect(importsOf('modules/index.ts')).toEqual(expect.arrayContaining(['modules/vcf']));
  });

  it('keep the engine free of the UI', () => {
    expect(wrong(f => !isUi(f), to => isUi(to) || /^(react|@codemirror)/.test(to))).toEqual([]);
    expect(files.filter(f => !isUi(f) && f.endsWith('.tsx'))).toEqual([]);
  });

  it('keep the rules, the sound and the modules free of the examples and of the assistant’s tools', () => {
    expect(wrong(f => /^(core|audio|modules)\//.test(f), to => /^(ai|presets|songs)(\/|$)/.test(to))).toEqual([]);
  });
});
