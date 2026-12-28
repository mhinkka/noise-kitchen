// A page to judge by ear how recordings sound whose pitch is painted (docs/clip-envelopes-plan.md, phase 2): four bars of an example song and the
// user's own files, bent in several ways, beside the same bars played anew with the pitch bend of the piano roll. See vite.config.ts here for how to build it.
import { renderSong } from '../../src/audio/offline';
import { bufferOf } from '../../src/audio/zoneSounds';
import { pitchOf } from '../../src/core/analysis/pitch';
import type { LanePoint } from '../../src/core/lanes';
import { makeTake } from '../../src/core/madeTake';
import { evenMap } from '../../src/core/stretch';
import { lineValue, type TakePoint } from '../../src/core/takeLines';
import { neonHarbour } from '../../src/songs/neonHarbour';
import { changed, level, RATE, showTrial, type Sound } from '../trialPage';

/** How long the bars are, in beats, and how often the bend of the piano roll moves, in beats. */
const BEATS = 16, FINE = 1 / 32;
const wobble = (from: number, to: number, semis: number, each: number): TakePoint[] =>
  Array.from({ length: Math.round((to - from) / FINE) + 1 }, (_, i) => [from + i * FINE, semis * Math.sin((2 * Math.PI * i * FINE) / each)]);

/** The ways of bending, by beats of 16. */
const WAYS: readonly { name: string; line: readonly TakePoint[] }[] = [
  { name: 'Original', line: [] },
  { name: 'Slide of 2', line: [[2, 0], [5, 2], [9, 2], [11, 0]] },
  { name: 'Vibrato', line: wobble(0, BEATS, 0.4, 0.4) },
  { name: 'Slide of 7', line: [[4, 0], [8, 7], [10, 7], [12, 0]] },
  { name: 'Octave down', line: [[8, 0], [14, -12]] },
];
/** What is out of tune in the recording to put right, in semitones, and where. */
const WRONG = -0.7;

/** A sound bent as painted. */
const bent = (b: AudioBuffer, line: readonly TakePoint[]) => changed(b, channels =>
  makeTake({ channels, rate: b.sampleRate, map: evenMap(b.duration, 1), secs: b.duration, bends: line.map(([beat, v]) => [(beat / BEATS) * b.duration, v]) }));

/** Four bars of one track. wrong: the beats from and to which it is out of tune in the recording to put right. */
function bars(name: string, about: string, from: number, track: string, wrong: readonly [number, number]): Sound {
  const song = neonHarbour('Trial'), kept = new Map<string, Promise<AudioBuffer>>();
  const flat: TakePoint[] = [[wrong[0], 0], [wrong[0], WRONG], [wrong[1], WRONG], [wrong[1], 0]];
  /** The bars played with the bend of the piano roll, which goes in small steps. The clips there go round every four or eight bars, from where these begin. */
  const played = (line: readonly TakePoint[]) => {
    const key = JSON.stringify(line), bend = Array.from({ length: BEATS / FINE }, (_, i): LanePoint => [i * FINE, line.length ? lineValue(line, i * FINE) : 0]);
    const tracks = song.tracks.filter(t => t.name === track).map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, lanes: { bend } })) }));
    if (!kept.has(key)) kept.set(key, renderSong({ ...song, tracks }, { from: from * 4, to: from * 4 + BEATS, tail: 0 }, { sampleRate: RATE }).then(s => level(bufferOf(s.channels, s.rate))));
    return kept.get(key)!;
  };
  const n = WAYS.length, right = flat.map(([beat, v]): TakePoint => [beat, -v]);
  return { name, about, rows: [
    { name: 'Painted', make: async i => (i === 0 ? played([]) : i < n ? bent(await played([]), WAYS[i].line).buf : i === n ? played(flat) : bent(await played(flat), right).buf) },
    { name: 'Played anew', make: i => played(i < n ? WAYS[i].line : i === n ? flat : []) },
  ] };
}

const NAMES = WAYS.map(w => w.name);
showTrial([...NAMES, 'Out of tune', 'Put right'], [
  bars('Voice', 'A synthesizer’s voice. Its long note in the second bar is out of tune in the last two buttons.', 16, 'Voice', [4, 7]),
  bars('Bass line', 'Low notes, the second bar out of tune in the last two buttons.', 16, 'Bass', [4, 8]),
  bars('Chords', 'Four notes at once: the hardest. The second chord is out of tune in the last two buttons.', 16, 'Strings', [4, 8]),
], { changes: NAMES, sound: (name, about, buf) => { level(buf); return { name, about, rows: [{ name: 'Painted', make: async i => (i ? bent(buf, WAYS[i].line).buf : buf) }] }; } });
/** For measuring in the page's console. */
Object.assign(window, { trial: { bent, WAYS, bars, pitchOf } });
