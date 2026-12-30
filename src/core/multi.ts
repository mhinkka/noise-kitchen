// What MULTI plays: an instrument made of several samples, each for a range of notes, with envelopes for volume and pan. It is kept in
// ModuleState.multi. Pure rules.
import { sanitizeEnvelope, type Envelope } from './envelope';
import { clamp } from './params';
import type { KitSounds, ModuleState } from './types';
import type { Loop } from './wavFile';

/**
 * A sample and the MIDI notes it plays for, from low to high. root: the note at which it sounds as recorded; cents: its fine tuning; gain: its
 * volume, where 1 leaves it as it is; pan: −1 (left) to 1 (right).
 */
export interface Zone { sample: string; low: number; high: number; root: number; cents: number; gain: number; pan: number; loop?: Loop }

/** Zones, of which the first with a note in its range plays it, and envelopes: volume from 0 to 1, pan from −1 to 1. */
export interface Multi { zones: readonly Zone[]; vol?: Envelope; pan?: Envelope }

/** The root and fine tuning with which a sample that plays this note, as MIDI counts, is in tune. */
export const tunedTo = (note: number): Pick<Zone, 'root' | 'cents'> => { const root = clamp(Math.round(note), 0, 127); return { root, cents: clamp(Math.round((root - note) * 100), -100, 100) }; };

/** The most zones. */
export const MAX_ZONES = 16;
/** The loudest a zone can be. */
export const MAX_GAIN = 2;
/** C4, at 0 V. */
const MIDDLE = 60;
const TOP = 127;

/** One with nothing in it. */
export const EMPTY_MULTI: Multi = { zones: [] };

const num = (x: unknown, low: number, high: number, def: number) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, low, high) : def);
const note = (x: unknown, def: number) => Math.round(num(x, 0, TOP, def));

function sanitizeZone(x: unknown): Zone | null {
  const z = x as Zone | null;
  if (!z || typeof z.sample !== 'string' || !z.sample) return null;
  const low = note(z.low, 0), out: Zone = {
    sample: z.sample.slice(0, 80), low, high: Math.max(low, note(z.high, TOP)), root: note(z.root, MIDDLE),
    cents: num(z.cents, -100, 100, 0), gain: num(z.gain, 0, MAX_GAIN, 1), pan: num(z.pan, -1, 1, 0),
  };
  const l = z.loop, isPlace = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
  if (l && isPlace(l.from) && isPlace(l.to) && l.to > l.from) out.loop = { from: l.from, to: l.to, kind: l.kind === 'both' ? 'both' : 'forward' };
  return out;
}

/** What is read back from storage, a file or a link, checked; undefined if it has nothing in it. */
export function sanitizeMulti(x: unknown): Multi | undefined {
  const m = x as Multi | null;
  if (!m || typeof m !== 'object') return undefined;
  const zones = (Array.isArray(m.zones) ? m.zones as unknown[] : []).flatMap(z => sanitizeZone(z) ?? []).slice(0, MAX_ZONES);
  const vol = sanitizeEnvelope(m.vol, 0, 1), pan = sanitizeEnvelope(m.pan, -1, 1);
  return zones.length || vol || pan ? { zones, ...(vol ? { vol } : {}), ...(pan ? { pan } : {}) } : undefined;
}

/** The zone that plays a note: the first with it in its range. */
export const zoneAt = (m: Multi, n: number): Zone | undefined => m.zones.find(z => n >= z.low && n <= z.high);

/**
 * Which zone a sounding note belongs to now, by its place in the list, or −1 if that zone is gone. A note keeps the zone it started with, which
 * may have been changed since. Zones of the same sample are told apart by their keys and root note, one of which may be the thing that changed.
 */
export function zoneIndexOf(zones: readonly Zone[], z: Zone): number {
  const same = zones.indexOf(z);
  if (same >= 0) return same;
  const alike = zones.map(o => (o.sample === z.sample ? Number(o.low === z.low) + Number(o.high === z.high) + Number(o.root === z.root) : 0)), most = Math.max(0, ...alike);
  return most >= 2 ? alike.indexOf(most) : -1;
}

/** The samples on the drums of a KIT. */
export const samplesOfKit = (kit: KitSounds | undefined): string[] => Object.values(kit ?? {}).flatMap(s => s.sample ?? []);

/** The samples a module uses: a SAMPLER's one, all of a MULTI, those on the drums of a KIT, or the wavetable a WAVE has from a file. */
export const samplesOf = (m: Pick<ModuleState, 'sample' | 'multi' | 'kit' | 'wave'>): string[] =>
  [...(m.sample ? [m.sample] : []), ...(m.multi?.zones.map(z => z.sample) ?? []), ...samplesOfKit(m.kit), ...(m.wave && 'sample' in m.wave ? [m.wave.sample] : [])];

/** Whether two loops are the same. */
export const sameLoop = (a?: Loop, b?: Loop) => a?.from === b?.from && a?.to === b?.to && a?.kind === b?.kind;

/** How much slower or faster than recorded a zone sounds at 0 V, in semitones. */
export const zoneShift = (z: Zone) => MIDDLE - z.root + z.cents / 100;

// ── Changing one ──────────────────────────────────────────────────

/** A sample to add. root: its note, where the file or its name tells it. */
export interface NewZone { sample: string; root?: number; loop?: Loop }

/**
 * Adds a sample. Its range goes halfway to the notes of the samples beside it, which give way. One whose note is not known gets the key after
 * the highest, so that a set of drums ends up one to a key. One at the same note as another takes the upper half of its keys. index: which zone it is; −1 when there is no room.
 */
export function addZone(m: Multi, { sample, root, loop }: NewZone): { multi: Multi; index: number } {
  if (m.zones.length >= MAX_ZONES) return { multi: m, index: -1 };
  let at = root ?? (m.zones.length ? Math.max(...m.zones.map(z => z.root)) + 1 : MIDDLE);
  while (at < TOP && root === undefined && m.zones.some(z => z.root === at)) at++;
  at = Math.min(at, TOP);
  const twin = m.zones.findIndex(z => z.root === at);
  if (twin >= 0) {
    const z = m.zones[twin], half = Math.floor((z.low + z.high) / 2), zones = [...m.zones];
    zones.splice(twin, 1, { ...z, high: half }, { sample, low: Math.min(half + 1, z.high), high: z.high, root: at, cents: 0, gain: 1, pan: 0, ...(loop ? { loop } : {}) });
    return { multi: { ...m, zones }, index: twin + 1 };
  }
  const below = m.zones.filter(z => z.root < at).sort((a, b) => b.root - a.root)[0], above = m.zones.filter(z => z.root > at).sort((a, b) => a.root - b.root)[0];
  const low = below ? Math.floor((below.root + at) / 2) + 1 : 0, high = above ? Math.floor((at + above.root) / 2) : TOP;
  const zone: Zone = { sample, low, high, root: at, cents: 0, gain: 1, pan: 0, ...(loop ? { loop } : {}) };
  const zones = m.zones.map(z => (z === below ? { ...z, high: clamp(z.high, z.low, Math.max(z.low, low - 1)) } : z === above ? { ...z, low: clamp(z.low, Math.min(z.high, high + 1), z.high) } : z)), index = below ? m.zones.indexOf(below) + 1 : 0;
  zones.splice(index, 0, zone);
  return { multi: { ...m, zones }, index };
}

/** Changes a zone. Its lowest and highest note push each other along. */
export function changeZone(m: Multi, i: number, change: Partial<Zone>): Multi {
  return {
    ...m, zones: m.zones.map((z, k) => {
      if (k !== i) return z;
      const next = { ...z, ...change };
      if (next.low > next.high) { if (change.low !== undefined) next.high = next.low; else next.low = next.high; }
      if (!next.loop) delete next.loop;
      return next;
    }),
  };
}

/** Takes a zone out. */
export const removeZone = (m: Multi, i: number): Multi => ({ ...m, zones: m.zones.filter((_, k) => k !== i) });

/** The MIDI note in a file's name, as in “Piano C#4” or “cello_Bb2”; undefined if there is none. */
export function noteInName(name: string): number | undefined {
  const all = [...name.matchAll(/(?:^|[\s_\-.(])([A-Ga-g])([#♯b♭]?)(-?\d)(?=$|[\s_\-.)])/g)], last = all[all.length - 1];
  if (!last) return undefined;
  const semis = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[last[1].toLowerCase()]!;
  const n = semis + (last[2] === '' ? 0 : '#♯'.includes(last[2]) ? 1 : -1) + 12 * (Number(last[3]) + 1);
  return n >= 0 && n <= TOP ? n : undefined;
}
