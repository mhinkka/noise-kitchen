// Building blocks for writing the example songs: a short notation for notes, clips, and tracks with the example
// instruments or ones of their own.
import { CABLE_COLORS } from '../core/cableColors';
import { withInfo, type Category } from '../core/instrumentInfo';
import { uid } from '../core/patch';
import { makeClip, type Clip, type Note, type Song, type Track } from '../core/song';
import type { Scene } from '../core/sceneData';
import type { Patch } from '../core/types';
import { withChanges } from '../presetKit';
import { PRESETS } from '../presets';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const VEL = 0.8;

/** The MIDI number of a note such as "F#4"; C4 is 60. */
function pitchOf(name: string): number {
  const [, note, octave] = /^([A-G]#?)(\d)$/.exec(name) ?? [];
  if (!note) throw new Error(`Not a note: ${name}`);
  return NAMES.indexOf(note) + 12 * (+octave + 1);
}

/**
 * Notes written one after another, such as "1/ C4 E4 0.5/ - C4+E4+G4". A number and a slash set how many beats
 * those after it last; "-" is a rest, and "+" joins the notes of a chord.
 */
export function melody(text: string): Note[] {
  const out: Note[] = [];
  let start = 0, length = 1;
  for (const word of text.trim().split(/\s+/)) {
    if (word.endsWith('/')) { length = +word.slice(0, -1); continue; }
    if (word !== '-') for (const name of word.split('+')) out.push({ pitch: pitchOf(name), start, length, vel: VEL });
    start += length;
  }
  return out;
}

/** A clip from one bar to another, counted from 0, in 4/4. every: repeats its first so many bars until the end. */
export function bars(from: number, to: number, notes: readonly Note[], every?: number): Clip {
  const clip = makeClip(from * 4, (to - from) * 4, notes.map(n => ({ ...n })));
  return every ? { ...clip, loop: every * 4 } : clip;
}

/**
 * A clip that holds a note throughout: the way to switch a gated sequencer on (see the gated instruments in the
 * songs). It is a new note in every bar, as playing from the middle of a note does not sound it.
 */
export const hold = (from: number, to: number): Clip => bars(from, to, melody('4/ C4'), 1);

/** An example instrument. With changes to its knobs it is another instrument, so it gets a name and description of its own. */
export function example(name: string, own?: { name: string; desc: string; changes: Scene }): Patch {
  const p = PRESETS.find(x => x.name === name);
  if (!p) throw new Error(`No example instrument called ${name}`);
  return own ? withInfo(withChanges(p.patch, own.changes), { name: own.name, desc: own.desc, category: p.category })
    : withInfo(p.patch, { name: p.name, desc: p.desc, category: p.category });
}

/** An instrument made for a song. */
export const instrument = (name: string, category: Category, desc: string, patch: Patch): Patch => withInfo(patch, { name, desc, category });

/** What a song's track is written as. */
interface TrackSpec { name: string; instrument: Patch; clips: Clip[]; vol?: number; pan?: number }

/** A song in 4/4, its tracks coloured in turn. */
export function makeSong(name: string, bpm: number, tracks: TrackSpec[]): Song {
  return {
    name, bpm, beatsPerBar: 4,
    tracks: tracks.map(({ vol = 1, pan = 0, ...t }, i): Track => ({ id: uid('track'), color: CABLE_COLORS[i % CABLE_COLORS.length], ...t, vol, pan })),
  };
}
