// Putting a melody heard in a recording (core/analysis/melody.ts) on the beats of a song. Nobody hums like a clock: the notes come early and late, and
// the tempo drifts. So the beat is followed from note to note, as a listener taps along, rather than counted from the first. Pure rules.
import type { MelodyNote } from './analysis/melody';
import { isAudioClip } from './audioClips';
import { paceOf, shownOf } from './audioTime';
import type { Harmony } from './chordFollow';
import { makeClip, type Clip, type Note } from './song';
import { beatsIn, type Tempo } from './songTime';
import { heardTake } from './takeFollow';
import { lineValue } from './takeLines';
import { firstSound } from './takeRounds';

/** The tempos a melody is taken to have, in beats a minute, and the one that is likeliest to begin with. */
const SLOWEST = 60, FASTEST = 180, USUAL = 108;
/** The grid that tempos are tried on: the sixteenth notes of a melody. */
const FINEST = 0.25;
/** The speeds beside the tempo given that a singer may drift to, a step apart. */
const SPEEDS = Array.from({ length: 13 }, (_, i) => 1 + (i - 6) * 0.025);
/** What a step of drift costs from one note to the next, and at the start. */
const DRIFT = 0.6, START = 0.5;
/** How exactly notes are placed in time: so many seconds, and so much of the time since the note before. */
const EXACT = 0.025, LOOSE = 0.04;
/** The most that a note out of time costs, so that one slip does not bend all the rest. */
const WORST = 9;
/** What a note costs that begins on the half of a beat, and one that begins elsewhere than there or on the beat: most melodies are made of beats. */
const HALF = 0.35, BETWEEN = 1.1;
/** What a tempo half or double as fast as the usual costs, for each note. */
const UNUSUAL = 0.2;

const tidy = (beats: number) => Math.round(beats * 1e6) / 1e6;

/** The best course of the beat through some notes. places: where each falls, in steps from a beat; cost: how well it fits, less being better. */
interface Beat { places: number[]; cost: number }

/**
 * Follows the beat through all notes at once (Viterbi's way): each note is some whole steps after the one before, at a speed that drifts slowly. A
 * course is known by its speed and by where in the beat it is. seconds: how long a step is; perBeat: how many steps make a beat.
 */
function beatOf(notes: readonly MelodyNote[], seconds: number, perBeat: number): Beat {
  const inBeat = Array.from({ length: perBeat }, (_, q) => (!q ? 0 : q * 2 === perBeat ? HALF : BETWEEN)), size = SPEEDS.length * perBeat;
  let so = Array.from({ length: size }, (_, s) => inBeat[s % perBeat] + START * Math.abs(Math.floor(s / perBeat) - 6));
  const came: { from: number; steps: number }[][] = [];
  for (let i = 1; i < notes.length; i++) {
    const time = notes[i].at - notes[i - 1].at, exact = EXACT + LOOSE * time;
    const next = Array<number>(size).fill(Infinity), back = Array.from({ length: size }, () => ({ from: 0, steps: 1 }));
    SPEEDS.forEach((speed, v) => {
      const about = Math.round(time / (seconds * speed));
      for (let steps = Math.max(1, about - 1); steps <= Math.max(1, about + 1); steps++) {
        const off = Math.min(WORST, ((time - steps * seconds * speed) / exact) ** 2 / 2);
        for (let w = Math.max(0, v - 2); w <= Math.min(SPEEDS.length - 1, v + 2); w++) for (let q = 0; q < perBeat; q++) {
          const from = w * perBeat + q, at = (q + steps) % perBeat, to = v * perBeat + at, cost = so[from] + off + inBeat[at] + DRIFT * Math.abs(v - w);
          if (cost < next[to]) { next[to] = cost; back[to] = { from, steps }; }
        }
      }
    });
    so = next;
    came.push(back);
  }
  const cost = Math.min(...so), gone: number[] = [];
  let state = so.indexOf(cost);
  for (let i = came.length - 1; i >= 0; i--) { gone.unshift(came[i][state].steps); state = came[i][state].from; }
  let place = state % perBeat;
  return { places: [place, ...gone.map(steps => (place += steps))], cost };
}

/** The tempo a melody is likely sung at. It is a guess: twice as fast in notes twice as long sounds the same. */
export function melodyTempo(notes: readonly MelodyNote[]): number {
  // A long one tells its tempo well before its end
  const some = notes.slice(0, 80), costs = Array.from({ length: FASTEST - SLOWEST + 1 }, (_, i) => {
    const bpm = SLOWEST + i;
    return { bpm, cost: beatOf(some, (60 / bpm) * FINEST, 1 / FINEST).cost + some.length * UNUSUAL * Math.abs(Math.log2(bpm / USUAL)) };
  });
  const { bpm } = costs.reduce((a, b) => (b.cost < a.cost ? b : a)), { places } = beatOf(some, (60 / bpm) * FINEST, 1 / FINEST), last = some.length - 1;
  // As it was sung from first to last, where that drifted from the one tried
  return last > 0 ? Math.round(((places[last] - places[0]) * FINEST * 60) / (some[last].at - some[0].at)) : bpm;
}

/** How a melody is written: the tempo it was sung at, the grid its notes go on in beats (0 for none), and how many semitones up. */
export interface MelodyWriting { bpm: number; grid: number; up?: number }

/** The notes of a melody in beats. The first is in the first beat: at its start, or later in it where the notes after it are on the beats then. On a grid a note ends where the next begins, if the breath between them is shorter than a step. */
export function melodyNotes(heard: readonly MelodyNote[], { bpm, grid, up = 0 }: MelodyWriting): Note[] {
  const beat = 60 / bpm, first = heard[0]?.at ?? 0, places = grid ? beatOf(heard, beat * grid, Math.max(1, Math.round(1 / grid))).places.map(p => p * grid) : heard.map(n => (n.at - first) / beat);
  return heard.map((n, i) => {
    const room = i + 1 < places.length ? places[i + 1] - places[i] : Infinity, held = n.secs / beat;
    const length = grid ? Math.min(room, Math.max(grid, Math.ceil(held / grid - 0.35) * grid)) : Math.min(room, held);
    return { pitch: n.pitch + up, start: tidy(places[i]), length: tidy(length), vel: n.vel };
  }).filter(n => n.pitch >= 0 && n.pitch <= 127);
}

/** Notes heard in a recording, to be written over it. drums: their pitches are drums, which stay the same however the recording is transposed. */
export interface WrittenNotes { notes: readonly Pick<MelodyNote, 'at' | 'secs' | 'pitch' | 'vel'>[]; drums?: boolean }

/** How near the sixteenths of the song most notes, and one of them, must lie to be put exactly there, in beats. */
const MOSTLY_NEAR = 0.04, NEAR = 0.07;
/** Notes put on the sixteenths of the song, where nearly all lie so close that it is their grid: a recording that the song was made to fit. from: where in the song they start. */
function onGrid(notes: Note[], from: number): Note[] {
  const off = (n: Note) => { const b = (from + n.start) * 4; return Math.abs(Math.round(b) - b) / 4; }, all = notes.map(off).sort((a, b) => a - b);
  if (all[Math.floor(all.length * 0.75)] > MOSTLY_NEAR) return notes;
  const put = (b: number) => { const g = Math.round((from + b) * 4) / 4 - from; return g >= 0 && Math.abs(g - b) <= NEAR ? g : b; };
  return notes.map(n => { const start = tidy(put(n.start)); return { ...n, start, length: tidy(Math.max(0.05, put(n.start + n.length) - start)) }; });
}

/** A clip of the notes in a recording, over the clip that plays it, each where it is heard, so that both sound together; undefined if none is within what the clip plays. */
export function clipOverRecording(c: Clip, { notes: heard, drums }: WrittenNotes, t: Tempo & Harmony): Clip | undefined {
  const shown = shownOf(c, t);
  if (!isAudioClip(c) || !shown) return undefined;
  const begins = firstSound(t, c.start, c.audio), pace = paceOf(t, c.audio, begins), end = c.loop ? Math.min(c.loop, c.length) : c.length;
  const { semis = 0, back, bends, secs } = heardTake(c.audio, t, begins, t);
  const notes = heard.flatMap((n): Note[] => {
    const at = back ? secs - n.at - n.secs : n.at, pitch = drums ? n.pitch : n.pitch + Math.round(semis + (bends ? lineValue(bends, n.at + n.secs / 2) : 0));
    if (at + n.secs <= 0 || pitch < 0 || pitch > 127) return [];
    const start = begins + beatsIn(pace, begins, at) - c.start, stop = begins + beatsIn(pace, begins, at + n.secs) - c.start;
    return start < -1e-6 || start >= end - 1e-6 ? [] : [{ pitch, start: tidy(Math.max(0, start)), length: tidy(Math.min(stop, end) - start), vel: n.vel }];
  });
  if (back) notes.sort((a, b) => a.start - b.start);
  return notes.length ? { ...makeClip(c.start, c.length, onGrid(notes, c.start)), ...(c.loop ? { loop: c.loop } : {}) } : undefined;
}
