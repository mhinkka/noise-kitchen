// Every preset must load cleanly and make sound: no broken cables, and no module left doing nothing.
import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/core/patch';
import { isSequencer, noteTargets, notesCanRun } from '../src/core/songPlayback';
import { enginePatch } from '../src/core/bypass';
import { polyLayout } from '../src/core/poly';
import { defOf, flatten } from '../src/core/subpatch';
import { levels } from '../src/core/subPath';
import type { Patch } from '../src/core/types';
import { tidyGm } from '../src/core/generalMidi';
import { CATEGORIES, presetNamed, PRESETS, withBuiltinGm } from '../src/presets';

/** The modules from which a chain of cables leads into one of the given modules. */
function feeding(p: Patch, into: Set<string>): Set<string> {
  const reach = new Set(into);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of p.cables) if (reach.has(c.to.m) && !reach.has(c.from.m)) { reach.add(c.from.m); grew = true; }
  }
  return reach;
}

describe('presets', () => {
  it('have unique names and known categories', () => {
    const names = PRESETS.map(p => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const p of PRESETS) expect(CATEGORIES, p.name).toContain(p.category);
  });

  it('have General MIDI programs that exist, each on one of them only', () => {
    const numbers = PRESETS.flatMap(p => p.gm ?? []);
    expect(numbers.map(tidyGm)).toEqual(numbers);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.length).toBe(129);
  });

  it('follow how hard a note is played when they have a General MIDI program', () => {
    for (const p of PRESETS.filter(x => x.gm && x.gm !== 'drums')) { // KIT does that by itself
      const { cables } = p.patch, has = (from: string, to: string) => cables.some(c => `${c.from.m}.${c.from.p}` === from && c.to.m === to);
      const chords = has('keys.pvel', 'vel');
      expect(chords || has('keys.vel', 'vel'), p.name).toBe(true);
      // Chords take all three thick cables: a mono pitch or gate beside them would play every voice alike
      expect(cables.filter(c => c.from.m === 'keys' && c.to.m !== 'scope').every(c => c.from.p.startsWith('p') === chords), p.name).toBe(true);
    }
  });

  it('give their program to a rack saved under their name before programs were kept, and to no other', () => {
    const p = { modules: [], cables: [] };
    expect(withBuiltinGm({ ...p, name: 'synth violin' }).gm).toBe(41);
    expect(withBuiltinGm({ ...p, name: 'Synth violin', gm: 42 }).gm).toBe(42);
    const mine = { ...p, name: 'My violin' };
    expect(withBuiltinGm(mine)).toBe(mine);
  });

  it('let the song choose their notes where QUANT does, but for those that bring chords or a tune of their own', () => {
    const quants = (p: Patch) => flatten(p).modules.filter(m => m.type === 'quant');
    const alone = PRESETS.filter(p => quants(p.patch).some(m => !m.params.song)).map(p => p.name);
    expect(alone.sort()).toEqual(['Scene melody', 'Sub-patch song', 'Switchyard']);
  });

  it('load unchanged, and say what they are', () => {
    for (const p of PRESETS) {
      expect(sanitize(JSON.parse(JSON.stringify(p.patch))), p.name).toEqual(p.patch);
      expect(p.desc.length, p.name).toBeGreaterThan(40);
    }
  });

  it('use every module: each one is cabled and reaches AUDIO', () => {
    const idle = PRESETS.flatMap(preset => {
      // Checked as the engine plays it, so modules inside sub-patches count too
      const p = flatten(preset.patch), heard = feeding(p, new Set(p.modules.filter(m => m.type === 'audio').map(m => m.id)));
      // SCOPE only shows, and modules without jacks (SCENES) work on knobs, not signals
      const jackless = (id: string) => { const d = defOf(p.modules.find(m => m.id === id)!); return !d.inputs.length && !d.outputs.length; };
      const left = p.modules.filter(m => m.type !== 'scope' && !jackless(m.id) && !heard.has(m.id)).map(m => `${preset.name}: ${m.id} (${m.type})`);
      return heard.size ? left : [`${preset.name}: no AUDIO`];
    });
    expect(idle).toEqual([]);
  });

  it('store scenes only of knobs that exist beside their SCENES', () => {
    const lost: string[] = [];
    let stored = 0;
    for (const preset of PRESETS) for (const { patch } of levels(preset.patch)) for (const sc of patch.modules) for (const scene of sc.scenes ?? []) {
      for (const [id, knobs] of Object.entries(scene ?? {})) {
        const m = patch.modules.find(x => x.id === id), ids = m ? defOf(m).params.map(pd => pd.id) : [];
        if (!m) lost.push(`${preset.name}: ${sc.id} stores missing module ${id}`);
        for (const k of Object.keys(knobs)) { stored++; if (!ids.includes(k)) lost.push(`${preset.name}: ${sc.id} stores ${id}.${k}`); }
      }
    }
    expect(lost).toEqual([]);
    expect(stored).toBeGreaterThan(0);
  });
});

describe('built-in instrument names', () => {
  it('are recognised whatever their case or spacing, and others are not', () => {
    expect(presetNamed('  basic VOICE ')?.name).toBe('Basic voice');
    expect(presetNamed('Basic voice 2')).toBeUndefined();
    expect(PRESETS.every(p => presetNamed(p.name) === p)).toBe(true);
  });
});

describe('built-in instruments that play chords', () => {
  /** SCOPE only draws them, and ARP takes a chord in to play its notes one after another. */
  const TAKES_ALL = ['scope', 'arp'];
  it('take the thick cables of KEYS and TRACK IN to modules that have a voice for each note', () => {
    const lost = PRESETS.flatMap(({ name, patch }) => {
      const { inChannels } = polyLayout(patch), at = new Map(patch.modules.map(m => [m.id, m]));
      return patch.cables.filter(({ from, to }) => ['keys', 'trackin'].includes(at.get(from.m)!.type) && ['pv', 'pg', 'pvel'].includes(from.p) && !TAKES_ALL.includes(at.get(to.m)!.type) && inChannels(to.m, to.p) < 2)
        .map(c => `${name}: ${c.from.p} into ${c.to.m}`);
    });
    expect(lost).toEqual([]);
  });
});

describe('built-in instruments with a sequencer', () => {
  /** What a keyboard gives that plays nothing by itself. */
  const SILENT = ['voct', 'pv', 'vel', 'pvel', 'bend', 'mod'];
  it('sound when a track plays them: its notes play something, or run the sequencer', () => {
    const waiting = PRESETS.filter(({ patch }) => {
      const p = enginePatch(patch), ids = new Set(noteTargets(p)), sequencers = p.modules.filter(isSequencer);
      return ids.size > 0 && sequencers.length > 0 && !sequencers.some(m => m.params.run >= 0.5) && !notesCanRun(patch)
        && !p.cables.some(c => ids.has(c.from.m) && !SILENT.includes(c.from.p));
    });
    expect(waiting.map(p => p.name)).toEqual([]);
  });
});
