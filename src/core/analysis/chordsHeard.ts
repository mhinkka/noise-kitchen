// The chords and the key of a piece of music, read on its beat: for each beat which of the twelve notes sound, the chord that has those, with as few
// changes as fit, mostly at bars; and the key those chords belong to, where major and its relative minor are told apart by the chords the music starts,
// ends and stays on. See decision 159.
import { CHORDS, makeChord, type Chord, type ChordKind } from '../chords';
import { SCALES, type ScaleId, type SongKey } from '../scales';
import { wrap } from '../params';
import type { BeatFound } from './beats';
import { LOW_TONE, TONES, type MusicCourse } from './course';

/** The kinds of chord that are told apart, and how much better than the plain ones each must fit, as plain ones are far more usual. */
const KINDS: readonly (readonly [kind: ChordKind, cost: number])[] = [['maj', 0], ['min', 0], ['7', 0.07], ['maj7', 0.07], ['m7', 0.07], ['sus4', 0.09], ['sus2', 0.1], ['dim', 0.1]];
/** What it costs to change the chord on the first beat of a bar, in its middle, and elsewhere. */
const AT_BAR = 0.2, AT_HALF = 0.4, AT_BEAT = 0.75;
/** From which note up the harmony is read, as MIDI notes, and up to which the bass, which tells the root: above the second, a bass note counts half as much with every octave. */
const HIGH_FROM = 48, BASS_TOP = 55, BASS_FULL = 40;
/** How far strong notes stand out from weak ones: below 1, less than they do in the sound. */
const CONTRAST = 0.7;
/** How strong the root in the bass counts beside how the notes fit. */
const BASS_SHARE = 0.5;

/** A chord from a time on, in seconds, and the beat it begins on. sure: how much better it fits than the next best chord of another root, 0 to 1 or so. */
export interface ChordHeard extends Chord { at: number; beat: number; sure: number }
/** A key it could be in, 1 for the likeliest. */
export interface KeyHeard { key: SongKey; score: number }
/** What was found: the keys with the likeliest first. */
export interface Harmony { chords: ChordHeard[]; keys: KeyHeard[]; sure: boolean }
/** What sounds on each beat: its notes, and how well every chord fits them. */
export interface BeatNotes { beats: readonly { high: Float64Array; low: Float64Array }[]; fit: readonly number[][] }

/** The strength of the twelve notes between two times: of the harmony and of the bass. A drum is over at once, so what counts in the harmony is what holds on: the middle of each note's strengths. A bass is often short: there it is their average. */
function notesBetween({ tones, toneHop }: MusicCourse, from: number, to: number): { high: Float64Array; low: Float64Array } {
  const a = Math.max(0, Math.round(from / toneHop)), b = Math.min(tones.length / TONES, Math.max(a + 1, Math.round(to / toneHop))), high = new Float64Array(12), low = new Float64Array(12), all: number[] = [];
  for (let n = 0; n < TONES && b > a; n++) {
    all.length = 0;
    for (let t = a; t < b; t++) all.push(tones[t * TONES + n]);
    all.sort((x, y) => x - y);
    const note = n + LOW_TONE;
    if (note < BASS_TOP) low[note % 12] += (all.reduce((x, y) => x + y, 0) / all.length) ** CONTRAST * Math.min(1, 2 ** ((BASS_FULL - note) / 12));
    // High ones are mostly harmonics of others
    if (note >= HIGH_FROM) high[note % 12] += ((all[all.length >> 1] + all[Math.floor(all.length * 0.75)]) / 2) ** CONTRAST * Math.min(1, 2 ** ((76 - note) / 12));
  }
  return { high, low };
}

/** How alike the shapes of two rows are, −1 to 1. */
function shape(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < 12; i++) { ma += a[i] / 12; mb += b[i] / 12; }
  for (let i = 0; i < 12; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** Every chord that is looked for, with the notes that it has. */
const STATES = KINDS.flatMap(([kind, cost]) => Array.from({ length: 12 }, (_, root) => {
  const notes = new Float64Array(12);
  CHORDS[kind].notes.forEach((n, i) => { notes[(root + n) % 12] = i === 0 ? 1 : i < 3 ? 0.9 : 0.7; });
  return { root, kind, cost, notes };
}));

/** Reads what sounds on each beat. at: the beats, in seconds. */
export function beatNotes(m: MusicCourse, at: readonly number[]): BeatNotes {
  const ends = [...at.slice(1), at[at.length - 1] + at[at.length - 1] - at[at.length - 2]], beats = at.map((t, i) => notesBetween(m, t, ends[i]));
  return { beats, fit: beats.map(({ high, low }) => {
    const most = Math.max(...low) || 1;
    return STATES.map(s => shape(high, s.notes) + BASS_SHARE * ((low[s.root] / most) - 0.5) - s.cost);
  }) };
}

/** The best way through the chords for some bars: one state for each beat, and how well it fits, for each beat. Where the bars are right, the chords change where that costs least. */
export function chordWay({ fit }: BeatNotes, { perBar, first }: Pick<BeatFound, 'perBar' | 'first'>): { way: number[]; fits: number } {
  const topOf = (v: readonly number[]) => v.reduce((x, y, i) => (y > v[x] ? i : x), 0), back: Int32Array[] = [];
  let sum = fit[0];
  for (let b = 1; b < fit.length; b++) {
    const was = sum, top = topOf(was), place = wrap(b - first, perBar), cost = place === 0 ? AT_BAR : perBar === 4 && place === 2 ? AT_HALF : AT_BEAT, from = new Int32Array(STATES.length);
    sum = fit[b].map((v, i) => { const stays = was[i] >= was[top] - cost; from[i] = stays ? i : top; return v + (stays ? was[i] : was[top] - cost); });
    back.push(from);
  }
  let now = topOf(sum);
  const way = [now], fits = sum[now] / fit.length;
  for (let b = back.length - 1; b >= 0; b--) way.unshift(now = back[b][now]);
  return { way, fits };
}

/** The chords and the key of a way through the beats. */
export function harmonyOf({ beats, fit }: BeatNotes, way: readonly number[], at: readonly number[]): Harmony {
  const chords: ChordHeard[] = [];
  for (let b = 0, from = 0; b <= way.length; b++) {
    if (b && way[b] === way[from]) continue;
    if (b) {
      const s = STATES[way[from]], mean = (i: number) => { let v = 0; for (let k = from; k < b; k++) v += fit[k][i]; return v / (b - from); };
      const other = Math.max(...STATES.flatMap((o, i) => (o.root === s.root ? [] : [mean(i)])));
      chords.push({ ...makeChord(s.root, s.kind), at: at[from], beat: from, sure: Math.max(0, mean(way[from]) - other) });
    }
    from = b;
  }
  const keys = keysOf(chords, way.length, beats);
  return { chords, keys, sure: !keys[1] || keys[1].score < 0.93 };
}

/** The scales that are looked for. */
const KEY_SCALES: readonly ScaleId[] = ['major', 'minor'];
/** How often each step of a key is heard (Krumhansl and Kessler). */
const PROFILES: Partial<Record<ScaleId, readonly number[]>> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] };

/** The keys that the notes and the chords belong to. */
function keysOf(chords: readonly ChordHeard[], length: number, beats: readonly { high: Float64Array; low: Float64Array }[]): KeyHeard[] {
  const notes = new Float64Array(12);
  for (const { high, low } of beats) for (let n = 0; n < 12; n++) notes[n] += high[n] + 0.5 * low[n];
  const share = (test: (c: ChordHeard) => boolean) => chords.reduce((v, c, i) => v + (test(c) ? (chords[i + 1]?.beat ?? length) - c.beat : 0), 0) / length;
  const isMinor = (c: Chord) => CHORDS[c.kind].notes.includes(3);
  const all = KEY_SCALES.flatMap(scale => Array.from({ length: 12 }, (_, root) => {
    const inside = SCALES[scale].notes, home = (c: Chord) => c.root === root && isMinor(c) === (scale === 'minor'), fifth = (c: Chord) => c.root === (root + 7) % 12;
    const fits = share(c => CHORDS[c.kind].notes.slice(0, 3).every(n => inside.includes(wrap(c.root + n - root, 12))));
    const by = shape(notes, Array.from({ length: 12 }, (_, n) => PROFILES[scale]![wrap(n - root, 12)]));
    const ends = (chords[0] && home(chords[0]) ? 0.12 : 0) + (chords.length && home(chords[chords.length - 1]) ? 0.08 : 0);
    return { key: { root, scale }, score: 0.6 * by + 0.5 * fits + 0.35 * share(home) + 0.1 * share(fifth) + ends };
  })).sort((a, b) => b.score - a.score);
  const top = all[0].score;
  return top > 0 ? all.filter(k => k.score > top * 0.75).slice(0, 3).map(k => ({ ...k, score: k.score / top })) : [];
}
