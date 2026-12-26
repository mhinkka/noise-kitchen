// Which notes the clips of a track play, and how they play a sample: told to the assistant with an instrument and with the analysis of a sample, as a
// sample played far from its own note lasts and sounds otherwise than it does by itself. Pure rules. See decision 152.
import { timeText } from '../analysis/words';
import { enginePatch } from '../bypass';
import { zoneAt, zoneShift } from '../multi';
import { allClips } from '../slots';
import { trackName, type Song, type Track } from '../song';
import { noteTargets, trackNotes } from '../songPlayback';
import { secondsBetween } from '../songTime';
import type { ModuleState, Patch } from '../types';
import { pct, pitchText } from './songReader';

/** The most pitches, and the most tracks that play a sample, that are told. */
const MOST_PITCHES = 6, MOST_TRACKS = 6;
/** The jacks that carry the pitch of a note, and the note that is 0 V in them. */
const PITCH_JACKS: readonly string[] = ['voct', 'pv'], MIDDLE = 60;
/** The knob of SAMPLER that transposes, in semitones. */
const transposed = (m: ModuleState) => m.params.pitch ?? 0;

/** A note played: its pitch, how long it is held, in seconds, and how hard. */
interface Played { pitch: number; secs: number; vel: number }

/** Every note of a track, on the timeline as it is heard, and in its clips to launch as written. */
function notesOf(s: Song, t: Track): Played[] {
  const here = trackNotes(s, t).map(n => ({ pitch: n.pitch, vel: n.vel, secs: secondsBetween(s, n.start, n.end) }));
  return [...here, ...allClips(t).slice(t.clips.length).flatMap(c => c.notes.map(n => ({ pitch: n.pitch, vel: n.vel, secs: (n.length * 60) / s.bpm })))];
}

/** How often each pitch plays, the most frequent first. */
function counted(notes: readonly Played[]): [number, number][] {
  const counts = new Map<number, number>();
  for (const { pitch } of notes) counts.set(pitch, (counts.get(pitch) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

/** The value in the middle of a list. */
const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** What the clips of a track play, in few words; undefined if they play no notes. */
export function clipsPlay(s: Song, t: Track): Record<string, string> | undefined {
  const notes = notesOf(s, t), all = counted(notes);
  if (!notes.length) return undefined;
  const pitches = all.map(([p]) => p);
  return {
    mostOften: all.slice(0, MOST_PITCHES).map(([p, n]) => `${pitchText(p)} ×${n}`).join(', '),
    pitches: `${all.length}, from ${pitchText(Math.min(...pitches))} to ${pitchText(Math.max(...pitches))}`,
    held: `mostly about ${timeText(middle(notes.map(n => n.secs)))}`, velocity: `mostly about ${pct(middle(notes.map(n => n.vel)))}`,
  };
}

/** By how many semitones a module moves a sample as it plays a note, and whether it loops it; undefined if it does not play it then. */
function shiftOf(m: ModuleState, sample: string, pitch: number): { semis: number; loops: boolean } | undefined {
  if (m.type === 'sampler') return m.sample === sample ? { semis: pitch - MIDDLE + transposed(m), loops: (m.params.loop ?? 0) >= 0.5 } : undefined;
  const z = m.multi && zoneAt(m.multi, pitch);
  return z?.sample === sample ? { semis: pitch - MIDDLE + zoneShift(z), loops: !!z.loop } : undefined;
}

/** The modules whose pitch comes straight from what plays the track's notes: of others it is not known here what they play. */
function pitchedBy(p: Patch): ModuleState[] {
  const from = new Set(noteTargets(p));
  return p.modules.filter(m => p.cables.some(c => c.to.m === m.id && c.to.p === 'voct' && from.has(c.from.m) && PITCH_JACKS.includes(c.from.p)));
}

/** How the song plays a sample, a line for each track: the note it plays most, how far that is from the sample's own, and what that does to it. secs: its length. */
export function sampleInSong(s: Song, sample: string, secs: number): string[] {
  return s.tracks.flatMap(t => {
    const modules = pitchedBy(enginePatch(t.instrument)).filter(m => m.type === 'sampler' || m.multi);
    if (!modules.length) return [];
    for (const [pitch] of counted(notesOf(s, t).filter(n => modules.some(m => shiftOf(m, sample, n.pitch))))) {
      const { semis, loops } = shiftOf(modules.find(m => shiftOf(m, sample, pitch))!, sample, pitch)!, off = Math.round(semis), speed = 2 ** (semis / 12);
      const how = !off ? 'its own note, so it sounds as measured here'
        : `${Math.abs(off)} semitone${Math.abs(off) === 1 ? '' : 's'} ${off > 0 ? 'above' : 'below'} its own note, so ${speed.toFixed(2)} times as fast: ${off > 0 ? 'brighter' : 'darker'}${loops ? '' : `, and ${timeText(secs / speed)} long in place of ${timeText(secs)}`}`;
      return [`“${trackName(t)}” (${t.id}) plays it mostly at ${pitchText(pitch)}, ${how}`];
    }
    return [];
  }).slice(0, MOST_TRACKS);
}
