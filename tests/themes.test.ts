import { readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { contrast, colorVariables, cssName, faded, MIXED, readable, themeOf, styleVariables, THEMES, type ColorName } from '../src/core/themes';
import { cableColorName, textOn, tidyPalette } from '../src/core/cableOps';
import { FLOOR, RAIL, ROW } from '../src/core/decorations/drawing';
import { getDef, moduleOrder } from '../src/modules';
import { START_SCRIPT } from '../tools/startTheme';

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
  expect(inCss).toEqual([...colorVariables(MIXED), ...styleVariables(MIXED, true)]);
  for (const t of THEMES) for (const [name, color] of colorVariables(t)) expect(color, `${t.name} ${name}`).toMatch(/^#[0-9a-f]{6}$/);
});

it('has no colour written out in the styles or the UI', () => {
  const found = styles.filter(s => s.f !== FIRST).flatMap(s => (s.css.match(WRITTEN) ?? []).filter(c => !SHADE.test(c)).map(c => `${s.f}: ${c}`));
  for (const { f, code } of scripts) if (!OWN.some(o => f.endsWith(o)))
    for (const m of code.matchAll(/(['"`][^'"`\n]*)(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\brgba?\(\s*\d[^)]*\))/gi)) if (!SHADE.test(m[2])) found.push(`${f}: ${m[2]}`);
  expect(found).toEqual([]);
});

it('names no colour as a variable that is something else', () => {
  const names = new Set([...colorVariables(MIXED), ...styleVariables(MIXED, true)].map(([name]) => name)), all = [...styles.filter(s => s.f !== FIRST).map(s => s.css), ...scripts.map(s => s.code)].join('\n');
  expect([...all.matchAll(/['"{;\s](--[\w-]+)(?:'|" as string\])?\s*:/g)].map(m => m[1]).filter(v => names.has(v))).toEqual([]);
});

it('uses every colour of a theme, and no variable that is none', () => {
  const names = new Set([...colorVariables(MIXED), ...styleVariables(MIXED, true)].map(([name]) => name)), all = [...styles.map(s => s.css), ...scripts.map(s => s.code)].join('\n');
  const unused = Object.keys(MIXED.colors).filter(k => !all.includes(`var(${cssName(k)})`) && !new RegExp(`colors\\(\\)\\.${k}\\b|'${k}'`).test(all));
  expect(unused).toEqual([]);
  // Anything else read must be set by some style or component
  const lost = [...new Set([...all.matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1]))].filter(v => !names.has(v) && !new RegExp(`(^|[{;\\s'"])${v}(['"]|\\s*:)`).test(all));
  expect(lost).toEqual([]);
});

/** Pairs that must be told apart: text, then what it is on. */
const list = (names: string) => names.split(' ') as ColorName[];
const GROUNDS = list('bg bar menu dialog header raised lane tip');
const TEXT: [text: ColorName[], on: ColorName[]][] = [
  [list('ink strong inkSoft inkDim mute'), [...GROUNDS, ...list('well lifted soft hover')]],
  [list('faint'), list('bar menu dialog')],
  [list('accent accentInk accentPale link infoInk infoPale frost onInk onSoft onText badInk badPale badText aiInk meterInk keyInk soloText focusInk goodInk'), list('bg bar menu dialog lane')],
  [list('accentInk'), list('raised lifted accentBg hover')], [list('accentPale'), list('accentBgSoft accentDeep accentBg')], [list('subInk subSoft'), list('subBg accentBgSoft')],
  [list('onSoft ink'), list('onBg')], [list('onText'), list('onFillBg raised')], [list('infoPale'), list('infoBg infoMid')], [list('frost'), list('infoBg')],
  [list('aiPale'), list('aiBg aiDeep')], [list('badInk'), list('raised badBg')], [list('badPale strong'), list('badBg')], [list('strong'), list('recBg shade')], [list('accentInk inkSoft'), list('shade')],
  [list('onAccent'), list('accent')], [list('onBright'), list('amber solo')], [list('onLit'), list('on')], [list('onFill'), list('danger dangerBg')],
  [list('panelInk panelSoft panelMute panelSel'), list('panelTop panelBottom')], [list('panelInk'), list('panelBright')], [list('outsInk'), list('outs outsLow')],
  [list('controlInk'), list('control controlLow pad padLow')], [list('recInk'), list('control controlLow')], [list('sceneInk'), list('sceneOn')],
  [list('screenInk screenGreen screenAmber screenGold screenRed screenDim trace on'), list('screen screenDeep screenSoft')], [list('keyCap'), list('keyWhite keyWhiteLow')], [list('keyBlackInk'), list('keyBlack keyBlackLow')],
  [list('codeComment codeString codeNumber codeName codeCall codeType'), list('well')],
];
/** Lights, marks and thin lines that say something. Borders that only frame a button are left out: its text shows where it is. */
const MARKS: [mark: ColorName[], on: ColorName[]][] = [
  [list('solo focus select accent bad warn badEdge info meter key'), list('bg bar lane')],
  // The text cursor, on what fields are on
  [list('accent'), list('well raised lifted soft')], [list('strong'), list('lane clipBase')], [list('select solo was knobTick'), list('panelTop')], [list('select'), list('rack')],
];
/** Pairs of Mixed that were so before there were themes, and are kept. Christmas has the same pale panels. */
const KNOWN = ['mixed onFill danger', 'dark onFill danger', 'mixed solo panelTop', 'mixed was panelTop', 'mixed select panelTop', 'mixed panelSel panelBottom', 'christmas solo panelTop', 'christmas was panelTop', 'christmas select panelTop'];

it('can be read in every theme', () => {
  const poor: string[] = [];
  for (const t of THEMES) for (const [pairs, enough] of [[TEXT, t.id === 'contrast' ? 7 : 4.5], [MARKS, t.id === 'contrast' ? 4.5 : 3]] as const) for (const [on, under] of pairs) for (const a of on) for (const b of under) {
    const c = contrast(t.colors[a], t.colors[b]);
    if (c < enough && !KNOWN.includes(`${t.id} ${a} ${b}`)) poor.push(`${t.id} ${a} on ${b}: ${c.toFixed(1)}`);
  }
  expect(poor).toEqual([]);
});

it('makes the colours of modules readable as text, and leaves those that are', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  expect(readable('#ecebe6', MIXED.colors.dialog)).toBe('#ecebe6');
  expect(contrast('hsl(0 100% 50%)', '#ff0000')).toBe(1);
  expect(contrast('hsl(225 85% 72%)', '#7b98f4')).toBeCloseTo(1, 1);
  for (const t of THEMES) for (const m of moduleOrder().map(getDef)) expect(contrast(readable(m.color, t.colors.dialog), t.colors.dialog), `${t.id} ${m.name}`).toBeGreaterThanOrEqual(4.5);
});

it('finds a theme by its id, and takes Mixed for what is none', () => {
  expect(THEMES.map(t => themeOf(t.id))).toEqual(THEMES);
  expect(new Set(THEMES.map(t => t.id)).size).toBe(THEMES.length);
  expect(themeOf('plaid')).toBe(MIXED);
  expect(themeOf(undefined)).toBe(MIXED);
});

it('gives the page the background of the theme before the app is read, and never fails', () => {
  const start = (kept: string | null) => {
    const set: Record<string, string> = {}, style = { setProperty: (k: string, v: string) => { set[k] = v; }, set colorScheme(v: string) { set.scheme = v; }, set background(v: string) { set.background = v; } };
    runInNewContext(START_SCRIPT, { localStorage: { getItem: () => kept }, document: { documentElement: { style } } });
    return set;
  };
  const { bg, mute } = themeOf('light').colors;
  expect(start('{"theme":"light"}')).toEqual({ '--bg': bg, '--mute': mute, background: bg, scheme: 'light' });
  for (const kept of ['{"theme":"mixed"}', '{}', '{"theme":"plaid"}', 'broken', null]) expect(start(kept)).toEqual({});
});

it('shows the pictures of a theme that has any, unless they are switched off', () => {
  const pictures = (id: string, decorated: boolean) => styleVariables(themeOf(id), decorated).filter(([name]) => name.startsWith('--deco-')).map(([, value]) => value);
  expect(pictures('halloween', false)).toEqual(['none', 'none', 'none']);
  expect(pictures('light', true)).toEqual(['none', 'none', 'none']);
  for (const p of pictures('halloween', true)) expect(p).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\)$/);
});

it('draws pictures that are whole, load nothing and stand still', () => {
  const drawn = THEMES.flatMap(t => (t.decoration ? Object.entries(t.decoration).map(([k, svg]) => ({ name: `${t.id} ${k}`, svg })) : []));
  expect(drawn).toHaveLength(21);
  for (const { name, svg } of drawn) {
    expect(svg.replace('http://www.w3.org/2000/svg', ''), name).not.toMatch(/https?:|<script|<animate|NaN|undefined/);
    const open: string[] = [];
    for (const [, end, tag, self] of svg.matchAll(/<(\/?)(\w+)[^>]*?(\/?)>/g)) { if (end) expect(open.pop(), name).toBe(tag); else if (!self) open.push(tag); }
    expect(open, name).toEqual([]);
    for (const [, id] of svg.matchAll(/url\(#(\w+)\)/g)) expect(svg, name).toContain(`id="${id}"`);
    expect(svg.length, name).toBeLessThan(20000);
  }
  expect(themeOf('halloween').decoration!.rack).toContain('#ff7a18');
  for (const bright of ['#e3262e', '#1fae4b']) expect(themeOf('christmas').decoration!.rack).toContain(bright);
});

it('has a row of pictures as high as a row of the rack', () => {
  expect(styles.find(s => s.f.startsWith('02-'))!.css).toContain(`var(--rail) ${FLOOR + 6}px ${FLOOR + RAIL}px,var(--rack-hole) ${FLOOR + RAIL}px ${ROW}px`);
});

it('suggests colours for cables, tracks and sections that are kept as they are, have names and can be seen', () => {
  for (const { id, colors, palettes: { cables, sections } } of THEMES) {
    expect([cables.length, sections.length], id).toEqual([7, 10]);
    for (const p of [cables, sections]) {
      expect(tidyPalette(p), id).toEqual(p);
      expect(new Set(p.map(cableColorName)).size, id).toBe(p.length);
      expect(p.filter(c => cableColorName(c).startsWith('#')), id).toEqual([]);
    }
    for (const c of sections) expect(contrast(c, textOn(c)), `${id} ${c}`).toBeGreaterThanOrEqual(id === 'synthwave' ? 4 : 4.3);
    // The default colours are older than the themes; those made for one stand out on its lanes, its rack and its panels
    if (cables !== MIXED.palettes.cables) for (const c of cables) for (const under of ['lane', 'rackBack'] as const) expect(contrast(c, colors[under]), `${id} ${c} ${under}`).toBeGreaterThanOrEqual(2.4);
  }
});
