// The operations of edit_instrument on what SAMPLER and MULTI play: which sample, and in MULTI for which keys, at which note, how loud and with which
// loop. Pure functions over core/multi.ts. See decision 94.
import { addZone, changeZone, EMPTY_MULTI, MAX_GAIN, MAX_ZONES, removeZone, type Zone } from '../multi';
import type { ModuleState, Patch } from '../types';
import type { Loop } from '../wavFile';
import type { Fields } from './opFields';
import { moduleIn } from './patchParts';
import { moduleLabel, pitchText } from './songReader';
import { ToolInputError } from './toolInput';

/** Their names. */
export const SAMPLE_OPS = ['setSample', 'addZone', 'changeZone', 'removeZone'] as const;
type SampleOp = typeof SAMPLE_OPS[number];
export const isSampleOp = (op: string): op is SampleOp => (SAMPLE_OPS as readonly string[]).includes(op);

/** A sample of this browser, with the note and the loop that its file or name tells. */
export interface KnownSample { id: string; name: string; root?: number; loop?: Loop }
/** Finds a sample by its id or name (case ignored). */
export type FindSample = (key: string) => KnownSample | undefined;

/** The sample named; an error for Claude if there is none. */
export function sampleIn(find: FindSample, key: string): KnownSample {
  const s = find(key);
  if (!s) throw new ToolInputError(`There is no sample “${key}” in this browser. list_saved lists them.`);
  return s;
}

/** The loop given: from and to in samples of the file, or false for none; undefined if it was left out. */
function loopIn(f: Fields): Loop | null | undefined {
  if (!f.has('loop')) return undefined;
  if (f.raw('loop') === false) return null;
  const l = f.object('loop')!, whole = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
  if (!whole(l.from) || !whole(l.to) || l.to <= l.from || (l.kind !== undefined && l.kind !== 'forward' && l.kind !== 'both')) {
    throw new ToolInputError('“loop” must be false, or {from, to, kind?: "forward" or "both"} in samples of the file, with to after from.');
  }
  return { from: l.from, to: l.to, kind: l.kind === 'both' ? 'both' : 'forward' };
}

/** The settings of a zone that were given. pitchOf: a note by its name or number. */
function zoneFields(f: Fields, pitchOf: (x: unknown) => number | undefined): Partial<Zone> {
  const out: Partial<Zone> = {};
  for (const k of ['root', 'low', 'high'] as const) {
    if (!f.has(k)) continue;
    const n = pitchOf(f.raw(k));
    if (n === undefined) throw new ToolInputError(`“${k}” must be a note such as C3 or F#2, or a number from 0 to 127 (C4 is 60).`);
    out[k] = n;
  }
  const cents = f.optNum('cents', -100, 100), volume = f.optNum('volume', 0, MAX_GAIN * 100), pan = f.optNum('pan', -100, 100), loop = loopIn(f);
  if (cents !== undefined) out.cents = cents;
  if (volume !== undefined) out.gain = volume / 100;
  if (pan !== undefined) out.pan = pan / 100;
  if (loop !== undefined) out.loop = loop ?? undefined;
  if (out.low !== undefined && out.high !== undefined && out.low > out.high) throw new ToolInputError('“low” must not be above “high”.');
  return out;
}

/** Applies one, and says what it did. */
export function applySampleOp(p: Patch, op: SampleOp, f: Fields, find: FindSample, pitchOf: (x: unknown) => number | undefined): { patch: Patch; text: string; module: string } {
  const m = moduleIn(p, f.str('module')), name = moduleLabel(m), put = (change: Partial<ModuleState>): Patch => ({ ...p, modules: p.modules.map(x => (x === m ? { ...m, ...change } : x)) });
  if (op === 'setSample') {
    if (m.type !== 'sampler') throw new ToolInputError(`setSample is for a SAMPLER; ${name} (${m.id}) is not one.${m.type === 'multi' ? ' For MULTI use addZone or changeZone.' : ''}`);
    const s = sampleIn(find, f.str('sample'));
    return { patch: put({ sample: s.id }), text: `Chose the sample “${s.name}” for ${name}`, module: m.id };
  }
  if (m.type !== 'multi') throw new ToolInputError(`${op} is for a MULTI; ${name} (${m.id}) is not one.${m.type === 'sampler' ? ' For SAMPLER use setSample.' : ''}`);
  const multi = m.multi ?? EMPTY_MULTI;
  if (op === 'addZone') {
    const s = sampleIn(find, f.str('sample')), given = zoneFields(f, pitchOf), root = given.root ?? s.root, added = addZone(multi, { sample: s.id, root, loop: s.loop });
    if (added.index < 0) throw new ToolInputError(`${name} (${m.id}) is full: it holds at most ${MAX_ZONES} samples.`);
    return { patch: put({ multi: changeZone(added.multi, added.index, given) }), text: `Added the sample “${s.name}” to ${name}`, module: m.id };
  }
  if (!multi.zones.length) throw new ToolInputError(`${name} (${m.id}) has no samples yet: use addZone.`);
  const at = f.whole('zone', 1, multi.zones.length) - 1;
  if (op === 'removeZone') return { patch: put({ multi: removeZone(multi, at) }), text: `Took sample ${at + 1} out of ${name}`, module: m.id };
  const key = f.optStr('sample'), s = key === undefined ? undefined : sampleIn(find, key), given = zoneFields(f, pitchOf);
  if (!s && !Object.keys(given).length) throw new ToolInputError('changeZone needs something to change.');
  // The loop of the sample there before says nothing of the new one
  const next = changeZone(multi, at, { ...(s ? { sample: s.id, loop: s.loop } : {}), ...given }), z = next.zones[at];
  const what = [s && `now “${s.name}”`, given.root !== undefined && `root ${pitchText(z.root)}`, given.cents !== undefined && `${z.cents} cents`, (given.low !== undefined || given.high !== undefined) && `keys ${pitchText(z.low)} to ${pitchText(z.high)}`,
    given.gain !== undefined && `volume ${Math.round(z.gain * 100)}%`, given.pan !== undefined && 'pan', 'loop' in given && (z.loop ? 'loop' : 'no loop')].filter(Boolean).join(', ');
  return { patch: put({ multi: next }), text: `Changed sample ${at + 1} of ${name}: ${what}`, module: m.id };
}
