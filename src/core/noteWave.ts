// The notes of a clip drawn as the waves of the samples that MULTI plays for them, as they sound: from each note's start, at its speed, round its loop,
// in its envelope and until it has died away. It is one outline with a value to a column of the picture, so that what it costs to draw goes by the
// width of the clip, not by how many notes there are. Pure rules; ui/tracks/clipNotes.tsx shows it. See docs/decisions.md, record 131.
import { enginePatch } from './bypass';
import { envelopeAfter, envelopeValue, type Envelope } from './envelope';
import { MODULE_GROUPS } from './moduleGroups';
import { zoneAt, zoneShift, type Multi, type Zone } from './multi';
import { noteTargets, playsSeveral, type PlacedNote } from './songPlayback';
import { beatsIn, secondsBetween, type Tempo } from './songTime';
import type { Patch } from './types';

/** A MULTI that plays the notes of a track. pitch: how far it is transposed, in semitones; rel: its release in seconds, Infinity for none; several: whether notes sound together; vel: whether they are as loud as their velocity. */
export interface NoteSound { multi: Multi; pitch: number; rel: number; several: boolean; vel: boolean }

/** The outline of a sample. values: the lowest and highest of bin i at 2i and 2i+1; fileRate: how many samples to the second the places of a loop count. */
export interface SampleOutline { values: Float32Array; bins: number; secs: number; channels: number; fileRate: number }

/** The lowest and highest value of each column of a picture, from −1 to 1. */
export interface Columns { lo: Float32Array; hi: Float32Array }

/** Release at the top of its travel: notes do not fade by themselves, if the volume envelope ends them (as in audio/multiAudio.ts). */
const NO_FADE = 20;
/** How finely the picture is drawn from the middle to the top. */
const STEPS = 100;

/** Keeps rounding from taking in the bin before the right one. */
const NEAR = 1e-6;

const SOURCES = new Set(MODULE_GROUPS.filter(g => g.id === 'source' || g.id === 'drums').flatMap(g => g.types));

/** The MULTI that plays an instrument's notes, if it is all that makes its sound and takes the notes as they are; undefined otherwise. */
export function noteSoundOf(instrument: Patch): NoteSound | undefined {
  if (!instrument.modules.some(m => m.type === 'multi' || m.sub)) return undefined;
  const p = enginePatch(instrument), sources = p.modules.filter(m => SOURCES.has(m.type)), m = sources[0], players = new Set(noteTargets(p));
  if (sources.length !== 1 || m.type !== 'multi' || !m.multi?.zones.length) return undefined;
  const into = (port: string) => p.cables.filter(c => c.to.m === m.id && c.to.p === port);
  const played = (port: string) => { const all = into(port); return all.length > 0 && all.every(c => players.has(c.from.m)); };
  if (!played('gate') || !played('voct')) return undefined;
  const rel = m.params.rel ?? 0.1, { vol } = m.multi, ends = vol?.points[vol.points.length - 1][1] === 0;
  return { multi: m.multi, pitch: m.params.pitch ?? 0, rel: rel >= NO_FADE && ends ? Infinity : rel, several: playsSeveral(instrument), vel: into('vel').length > 0 };
}

/** The samples that notes play. */
export const samplesPlayed = (sound: NoteSound, notes: readonly PlacedNote[]) => [...new Set(notes.flatMap(n => zoneAt(sound.multi, n.pitch)?.sample ?? []))];

/** Whether a sample plays at more than one pitch in these notes, so that their pitches say something. */
export function playsPitches(sound: NoteSound, notes: readonly PlacedNote[]): boolean {
  const first = new Map<Zone, number>();
  return notes.some(n => {
    const z = zoneAt(sound.multi, n.pitch);
    if (!z) return false;
    if (!first.has(z)) first.set(z, n.pitch);
    return first.get(z) !== n.pitch;
  });
}

/** The part of a sample heard from one moment of a note to another, in seconds of the sample; undefined once it has ended. */
function partAt(from: number, to: number, secs: number, loop?: { from: number; to: number; both: boolean }): [number, number] | undefined {
  if (!loop) return from < secs ? [from, Math.min(to, secs)] : undefined;
  if (to <= loop.to) return [from, to];
  const size = loop.to - loop.from;
  if (to - from >= size) return [loop.from, loop.to];
  const at = (from - loop.from) % (loop.both ? 2 * size : size), back = at >= size, x = loop.from + (back ? 2 * size - at : at);
  return back ? [Math.max(loop.from, x - (to - from)), x] : [x, Math.min(loop.to, x + to - from)];
}

/** How loud the volume envelope is, some seconds into a note that is held for `held` seconds. */
const envelopeAt = (e: Envelope, t: number, held: number) =>
  envelopeValue(e, t <= held ? envelopeAfter(e, 0, t, true) : envelopeAfter(e, envelopeAfter(e, 0, held, true), t - held, false));

/**
 * Draws notes into columns, of which the first starts at beat `from` and `perBeat` make a beat. notes: in order, placed in the song. Notes that sound
 * together show the louder of them, not their sum.
 */
export function noteColumns(sound: NoteSound, notes: readonly PlacedNote[], outlineOf: (sample: string) => SampleOutline | undefined, tempo: Tempo, from: number, columns: number, perBeat: number): Columns {
  const lo = new Float32Array(columns), hi = new Float32Array(columns), { vol } = sound.multi;
  notes.forEach((n, i) => {
    const zone = zoneAt(sound.multi, n.pitch), o = zone && outlineOf(zone.sample);
    if (!zone || !o?.bins) return;
    const speed = 2 ** ((n.pitch - 60 + zoneShift(zone) + sound.pitch) / 12), held = secondsBetween(tempo, n.start, n.end);
    const l = zone.loop, to = l && Math.min(l.to / o.fileRate, o.secs), loop = l && to! > l.from / o.fileRate ? { from: l.from / o.fileRate, to: to!, both: l.kind === 'both' } : undefined;
    // Until it has faded, or its sample has ended, or the next one takes its place
    let ends = Math.min(held + sound.rel, loop ? Infinity : o.secs / speed), last = from + columns / perBeat;
    const next = sound.several ? undefined : notes[i + 1];
    if (next && next.start > n.start) last = Math.min(last, next.start);
    ends = Math.min(ends, secondsBetween(tempo, n.start, last));
    // MULTI plays a sample of one channel 3 dB softer on each side, as its panning keeps the power
    const gain = zone.gain * (sound.vel ? n.vel : 1) * (o.channels === 1 ? Math.SQRT1_2 : 1);
    const first = Math.max(0, Math.floor((n.start - from) * perBeat)), end = Math.min(columns, Math.max(first + 1, Math.ceil((n.start + beatsIn(tempo, n.start, ends) - from) * perBeat - NEAR)));
    const each = ends / Math.max(1, (beatsIn(tempo, n.start, ends)) * perBeat), perSec = o.bins / o.secs;
    for (let x = first; x < end; x++) {
      const t = (x - first) * each, part = partAt(t * speed, (t + each) * speed, o.secs, loop);
      if (!part) break;
      const loud = gain * (vol ? envelopeAt(vol, t, held) : 1) * (t > held && sound.rel < Infinity ? Math.max(0, 1 - (t - held) / sound.rel) : 1);
      const a = Math.min(o.bins - 1, Math.floor(part[0] * perSec + NEAR)), b = Math.min(o.bins, Math.max(a + 1, Math.floor(part[1] * perSec + NEAR)));
      for (let k = a; k < b; k++) {
        const low = o.values[2 * k] * loud, high = o.values[2 * k + 1] * loud;
        if (low < lo[x]) lo[x] = low;
        if (high > hi[x]) hi[x] = high;
      }
    }
  });
  return { lo, hi };
}

/** The columns as an outline to fill, each a unit wide, from −100 (top) to 100; nothing where it is silent. */
export function columnsPath({ lo, hi }: Columns): string {
  const out: string[] = [], top = (x: number) => Math.round(-Math.min(1, hi[x]) * STEPS), low = (x: number) => Math.round(-Math.max(-1, lo[x]) * STEPS);
  const silent = (x: number) => x >= hi.length || top(x) === low(x);
  for (let x = 0; x < hi.length; x++) {
    if (silent(x)) continue;
    const up: string[] = [], down: string[] = [];
    for (; !silent(x); x++) { up.push(`${x} ${top(x)}`); down.push(`${x} ${low(x)}`); }
    // To the far side of its last column, so that one alone is seen as well
    out.push(`M${up.join('L')}H${x}V${low(x - 1)}L${down.reverse().join('L')}Z`);
  }
  return out.join('');
}
