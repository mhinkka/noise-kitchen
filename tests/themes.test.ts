import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { cssColors, cssName, faded, MIXED } from '../src/core/themes';

const STYLES = 'src/styles', FIRST = '00-theme.css';
/** Colours written out: black in any strength and white let through are for shadows, darkening and shine, which are no theme's. */
const WRITTEN = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)/gi, SHADE = /^#(000[0-9a-f]?|000000([0-9a-f]{2})?|fff[0-9a-e]|ffffff[0-9a-e][0-9a-f])$/i;
/** Files of the UI with colours of their own: the logo, the frame round a cable's end, and the white behind a picture sent to the assistant. */
const OWN = ['logo.tsx', 'cables.tsx', 'pictures.ts'];

const read = (file: string) => readFileSync(file, 'utf8');
const styles = readdirSync(STYLES).filter(f => f.endsWith('.css')).map(f => ({ f, css: read(join(STYLES, f)).replace(/\/\*[^]*?\*\//g, '') }));
const scripts = (readdirSync('src/ui', { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f)).map(f => ({ f, code: read(join('src/ui', f)) })).concat({ f: 'App.tsx', code: read('src/App.tsx') });

it('names a colour as its CSS variable, and lets colours through', () => {
  expect(cssName('panelTop')).toBe('--panel-top');
  expect(cssName('keyBlackDownLow')).toBe('--key-black-down-low');
  expect(faded('#102030', 0.5)).toBe('#10203080');
  expect(faded('#102030', 0.02)).toBe('#10203005');
});

it('starts the page in the colours of Mixed', () => {
  const inCss = [...styles.find(s => s.f === FIRST)!.css.matchAll(/(--[\w-]+):([^;]+);/g)].map(m => [m[1], m[2]]);
  expect(inCss).toEqual(cssColors(MIXED));
  for (const [, color] of inCss) expect(color).toMatch(/^#[0-9a-f]{6}$/);
});

it('has no colour written out in the styles or the UI', () => {
  const found = styles.filter(s => s.f !== FIRST).flatMap(s => (s.css.match(WRITTEN) ?? []).filter(c => !SHADE.test(c)).map(c => `${s.f}: ${c}`));
  for (const { f, code } of scripts) if (!OWN.some(o => f.endsWith(o)))
    for (const m of code.matchAll(/(['"`][^'"`\n]*)(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\brgba?\(\s*\d[^)]*\))/gi)) if (!SHADE.test(m[2])) found.push(`${f}: ${m[2]}`);
  expect(found).toEqual([]);
});

it('names no colour as a variable that is something else', () => {
  const names = new Set(cssColors(MIXED).map(([name]) => name)), all = [...styles.filter(s => s.f !== FIRST).map(s => s.css), ...scripts.map(s => s.code)].join('\n');
  expect([...all.matchAll(/['"{;\s](--[\w-]+)(?:'|" as string\])?\s*:/g)].map(m => m[1]).filter(v => names.has(v))).toEqual([]);
});

it('uses every colour of a theme, and no variable that is none', () => {
  const names = new Set(cssColors(MIXED).map(([name]) => name)), all = [...styles.map(s => s.css), ...scripts.map(s => s.code)].join('\n');
  const unused = Object.keys(MIXED.colors).filter(k => !all.includes(`var(${cssName(k)})`) && !new RegExp(`colors\\(\\)\\.${k}\\b|'${k}'`).test(all));
  expect(unused).toEqual([]);
  // Anything else read must be set by some style or component
  const lost = [...new Set([...all.matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1]))].filter(v => !names.has(v) && !new RegExp(`(^|[{;\\s'"])${v}(['"]|\\s*:)`).test(all));
  expect(lost).toEqual([]);
});
