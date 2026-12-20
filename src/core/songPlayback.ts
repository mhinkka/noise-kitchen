// The rules for playing a song's notes, without any sound: which notes start in a stretch of the song, and
// which modules play a track's notes. audio/transport.ts runs them, with the time from core/songTime.ts.
// See docs/daw-plan.md.
import { trackOf, type Clip } from './song';
import type { ModType, Patch } from './types';

/** A clip's note placed in the song: start and end are beats from the start of the song. */
export interface PlacedNote { pitch: number; vel: number; start: number; end: number }

/**
 * The notes that start from beat `from` up to but not including `to`, in order. A note ends with its clip
 * at the latest, and notes past their clip's end are left out.
 */
export function notesStarting(clips: readonly Clip[], from: number, to: number): PlacedNote[] {
  const out: PlacedNote[] = [];
  for (const c of clips) {
    const clipEnd = c.start + c.length;
    if (c.start >= to || clipEnd <= from) continue;
    for (const n of c.notes) {
      const start = c.start + n.start;
      if (start < from || start >= to || start >= clipEnd) continue;
      out.push({ pitch: n.pitch, vel: n.vel, start, end: Math.min(start + n.length, clipEnd) });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The jacks of TRACK IN that carry the track's notes; its others are for timing. */
const NOTE_JACKS: readonly string[] = ['voct', 'gate', 'vel', 'pv', 'pg', 'pvel'];
/** Modules a track plays when no TRACK IN takes its notes. */
const KEYBOARDS: readonly ModType[] = ['keys', 'midicv'];

/**
 * The ids of the modules that play a track's notes: every TRACK IN with a note jack patched, or if there
 * is none, every KEYS and MIDI-CV. A TRACK IN used only for its Clock or Run leaves the notes to the keyboards.
 * modules, cables: the instrument as the engine plays it, with sub-patches opened up (see enginePatch).
 */
export function noteTargets({ modules, cables }: Patch): string[] {
  const patched = new Set(cables.filter(c => NOTE_JACKS.includes(c.from.p)).map(c => c.from.m));
  const ids = (ok: (t: ModType) => boolean) => modules.filter(m => ok(m.type)).map(m => m.id);
  const inputs = ids(t => t === 'trackin').filter(id => patched.has(id));
  return inputs.length ? inputs : ids(t => KEYBOARDS.includes(t));
}

/** noteTargets for every track of a song's engine patch (see songEnginePatch), by track id. */
export function songNoteTargets(p: Patch): Map<string, string[]> {
  const byTrack = new Map<string, Patch>();
  const of = (id: string) => {
    const track = trackOf(id) ?? '';
    let t = byTrack.get(track);
    if (!t) byTrack.set(track, (t = { modules: [], cables: [] }));
    return t;
  };
  for (const m of p.modules) of(m.id).modules.push(m);
  for (const c of p.cables) of(c.from.m).cables.push(c);
  return new Map([...byTrack].map(([id, t]) => [id, noteTargets(t)]));
}
