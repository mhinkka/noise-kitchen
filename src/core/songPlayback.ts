// The rules for playing a song's notes, without any sound: which notes start in a stretch of the song, and
// which modules play a track's notes. audio/transport.ts runs them, with the time from core/songTime.ts.
// See docs/daw-plan.md.
import { enginePatch } from './bypass';
import { heardPitches, settled, type Harmony } from './chordFollow';
import { allClips } from './slots';
import { trackOf, type Clip, type Song, type Track } from './song';
import { defOf } from './subpatch';
import type { ModType, Patch } from './types';

/** A clip's note placed in the song: start and end are beats from the start of the song. */
export interface PlacedNote { pitch: number; vel: number; start: number; end: number }

/**
 * The notes that start from beat `from` up to but not including `to`, in order. A note ends with its clip
 * at the latest, and in a repeating clip with its round; notes outside their clip are left out.
 * harmony: what clips that follow the chords follow (see harmonyOf); without it they play what is written.
 */
export function notesStarting(clips: readonly Clip[], from: number, to: number, harmony?: Harmony): PlacedNote[] {
  const out: PlacedNote[] = [];
  for (const c of clips) {
    const clipEnd = c.start + c.length;
    if (c.start >= to || clipEnd <= from) continue;
    const size = c.loop ?? c.length;
    // A clip that does not repeat is one round, the first. Rounds outside from–to have no notes to look at
    const first = Math.max(0, Math.floor((from - c.start) / size));
    const last = c.loop ? Math.floor((Math.min(to, clipEnd) - c.start) / size) : 0;
    for (let k = c.loop ? first : 0; k <= last; k++) {
      const round = c.start + k * size, roundEnd = Math.min(round + size, clipEnd), heard = heardPitches(c, round, harmony);
      for (const [i, n] of c.notes.entries()) {
        const start = round + n.start;
        if (n.start < 0 || n.start >= size || start < from || start >= to || start >= clipEnd) continue;
        const pitch = heard ? heard[i] : n.pitch;
        if (pitch >= 0) out.push({ pitch, vel: n.vel, start, end: Math.min(start + n.length, roundEnd) });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The jacks of TRACK IN that carry the track's notes; its others are for timing. */
const NOTE_JACKS: readonly string[] = ['voct', 'gate', 'vel', 'pv', 'pg', 'pvel'];
/** Modules a track plays when no TRACK IN takes its notes. */
const KEYBOARDS: readonly ModType[] = ['keys', 'midicv', 'kit'];

/**
 * The ids of the modules that play a track's notes: every TRACK IN with a note jack patched, or if there
 * is none, every KEYS, MIDI-CV and KIT. A TRACK IN used only for its Clock or Run leaves the notes to the keyboards.
 * modules, cables: the instrument as the engine plays it, with sub-patches opened up (see enginePatch).
 */
export function noteTargets({ modules, cables }: Patch): string[] {
  const patched = new Set(cables.filter(c => NOTE_JACKS.includes(c.from.p)).map(c => c.from.m));
  const ids = (ok: (t: ModType) => boolean) => modules.filter(m => ok(m.type)).map(m => m.id);
  const inputs = ids(t => t === 'trackin').filter(id => patched.has(id));
  return inputs.length ? inputs : ids(t => KEYBOARDS.includes(t));
}

/** Whether an instrument plays its track's notes on a drum kit alone, or stands for one: its notes then name drums, not pitches. */
export function playsDrums(instrument: Patch): boolean {
  if (instrument.gm) return instrument.gm === 'drums';
  const p = enginePatch(instrument), ids = new Set(noteTargets(p));
  return ids.size > 0 && p.modules.every(m => !ids.has(m.id) || m.type === 'kit');
}

/** What the clips of a track follow: the song's chords and keys, or undefined where none does. Drums never follow, as their notes are not pitches. */
export const harmonyOf = ({ chords, key, keys }: Harmony, t: Track): Harmony | undefined =>
  (chords && allClips(t).some(c => c.follow) && !playsDrums(t.instrument) ? { chords, key, keys } : undefined);

/** The notes of a track that start from one beat up to another, as they are heard. */
export const trackNotes = (s: Song, t: Track, from = 0, to = Infinity) => notesStarting(t.clips, from, to, harmonyOf(s, t));

/** A clip with its notes as they are heard, which is what is shown and edited (see settled). */
export function heardClip(s: Song, c: Clip): Clip {
  const t = c.follow && s.tracks.find(x => allClips(x).includes(c));
  return t ? settled(c, harmonyOf(s, t)) : c;
}

/** The jacks that carry several notes on one cable. */
const POLY_JACKS: readonly string[] = ['pv', 'pg', 'pvel'];
/** Whether an instrument can sound several of its track's notes at once (see NoteModule). */
export function playsSeveral(instrument: Patch): boolean {
  const p = enginePatch(instrument), ids = new Set(noteTargets(p));
  return p.modules.some(m => ids.has(m.id) && (m.params.poly >= 0.5 || p.cables.some(c => c.from.m === m.id && POLY_JACKS.includes(c.from.p))));
}

/**
 * Where an instrument's track notes go, for showing: the names of the modules that play them, each once.
 * unpatched: none plays them, but there is a TRACK IN that only needs its note jacks patched.
 */
export function noteRoute(instrument: Patch): { names: string[]; unpatched: boolean } {
  const p = enginePatch(instrument), ids = new Set(noteTargets(p));
  const names = [...new Set(p.modules.filter(m => ids.has(m.id)).map(m => defOf(m).name))];
  return { names, unpatched: !names.length && p.modules.some(m => m.type === 'trackin') };
}

/** The ids of the modules that pitch bend and modulation reach: those that play the notes, and every TRACK IN, for its jacks. */
const controlTargets = (p: Patch): string[] => [...new Set([...noteTargets(p), ...p.modules.filter(m => m.type === 'trackin').map(m => m.id)])];

/** The modules of a track that its clips play: with their notes, and with their lanes (see core/lanes.ts). */
export interface TrackTargets { notes: string[]; controls: string[] }

/** The targets of every track of a song's engine patch (see songEnginePatch), by track id. */
export function songNoteTargets(p: Patch): Map<string, TrackTargets> {
  const byTrack = new Map<string, Patch>();
  const of = (id: string) => {
    const track = trackOf(id) ?? '';
    let t = byTrack.get(track);
    if (!t) byTrack.set(track, (t = { modules: [], cables: [] }));
    return t;
  };
  for (const m of p.modules) of(m.id).modules.push(m);
  for (const c of p.cables) of(c.from.m).cables.push(c);
  return new Map([...byTrack].map(([id, t]) => [id, { notes: noteTargets(t), controls: controlTargets(t) }]));
}
