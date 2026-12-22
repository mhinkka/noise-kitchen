// Chords: their kinds and names, the notes they are played with, those that fit a key, and progressions to start from. Pure rules;
// core/chordTrack.ts places chords along a song.
import { wrap } from './params';
import { noteInKey, SCALES, type SongKey } from './scales';
import { MAX_BEAT } from './songTime';

/** What a chord is, whatever note it stands on. 'none': no chord. */
export type ChordKind = 'maj' | 'min' | 'dim' | 'aug' | 'sus2' | 'sus4' | '6' | 'm6' | '7' | 'maj7' | 'm7' | 'm7b5' | 'dim7' | '9' | 'maj9' | 'm9' | 'none';

/** The kinds: what each is called, what follows the note in its name, and its notes in semitones from the root. */
export const CHORDS: Record<ChordKind, { label: string; suffix: string; notes: readonly number[] }> = {
  maj: { label: 'Major', suffix: '', notes: [0, 4, 7] },
  min: { label: 'Minor', suffix: 'm', notes: [0, 3, 7] },
  '7': { label: 'Seventh', suffix: '7', notes: [0, 4, 7, 10] },
  maj7: { label: 'Major seventh', suffix: 'maj7', notes: [0, 4, 7, 11] },
  m7: { label: 'Minor seventh', suffix: 'm7', notes: [0, 3, 7, 10] },
  sus2: { label: 'Suspended second', suffix: 'sus2', notes: [0, 2, 7] },
  sus4: { label: 'Suspended fourth', suffix: 'sus4', notes: [0, 5, 7] },
  '6': { label: 'Sixth', suffix: '6', notes: [0, 4, 7, 9] },
  m6: { label: 'Minor sixth', suffix: 'm6', notes: [0, 3, 7, 9] },
  '9': { label: 'Ninth', suffix: '9', notes: [0, 4, 7, 10, 14] },
  maj9: { label: 'Major ninth', suffix: 'maj9', notes: [0, 4, 7, 11, 14] },
  m9: { label: 'Minor ninth', suffix: 'm9', notes: [0, 3, 7, 10, 14] },
  dim: { label: 'Diminished', suffix: 'dim', notes: [0, 3, 6] },
  dim7: { label: 'Diminished seventh', suffix: 'dim7', notes: [0, 3, 6, 9] },
  m7b5: { label: 'Half-diminished', suffix: 'm7♭5', notes: [0, 3, 6, 10] },
  aug: { label: 'Augmented', suffix: 'aug', notes: [0, 4, 8] },
  none: { label: 'No chord', suffix: '', notes: [] },
};
/** The kinds to choose from, the most used first. */
export const CHORD_KINDS: readonly ChordKind[] = ['maj', 'min', '7', 'maj7', 'm7', 'sus2', 'sus4', '6', 'm6', '9', 'maj9', 'm9', 'dim', 'dim7', 'm7b5', 'aug'];

/** A chord on a note (0 for C to 11). bass: another lowest note than the root, as in C/E. */
export interface Chord { root: number; kind: ChordKind; bass?: number }
/** A chord from a beat of the song on, until the next. */
export interface ChordChange extends Chord { beat: number }

/** The most chords a song keeps. */
export const MAX_CHORDS = 1000;

/** The chord on some notes, without a bass that is its root anyway. */
export const makeChord = (root: number, kind: ChordKind, bass?: number): Chord => ({ root, kind, ...(bass !== undefined && bass !== root && kind !== 'none' ? { bass } : {}) });

/** The chord at a beat, if one has started. chords: in order. */
export function chordAt(chords: readonly ChordChange[] | undefined, beat: number): ChordChange | undefined {
  let a = 0, b = chords?.length ?? 0; // the first that starts later is from a to b
  while (a < b) { const middle = (a + b) >> 1; if (chords![middle].beat > beat) b = middle; else a = middle + 1; }
  return chords?.[a - 1];
}

/** The chords read back from storage, in order and one to a beat, without the broken. early: they may start before the first beat, as in a clip whose start was cut. */
export function sanitizeChords(x: unknown, early = false): ChordChange[] {
  const isNote = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 12;
  const byBeat = new Map<number, ChordChange>();
  for (const c of (Array.isArray(x) ? x : []) as (Partial<ChordChange> | null)[]) {
    if (!c || typeof c.beat !== 'number' || !(c.beat >= (early ? -MAX_BEAT : 0)) || !isNote(c.root) || typeof c.kind !== 'string' || !Object.keys(CHORDS).includes(c.kind)) continue;
    const beat = Math.min(c.beat, MAX_BEAT);
    byBeat.set(beat, { beat, ...makeChord(c.root, c.kind, isNote(c.bass) ? c.bass : undefined) });
  }
  return [...byBeat.values()].sort((a, b) => a.beat - b.beat).slice(0, MAX_CHORDS);
}

// ---------------------------------------------------------------------------------------------------
// Names

/** What stands for no chord, as in printed music. */
const NO_CHORD = 'N.C.';

/** The name of a chord: "Am7", "C/E". Its notes are named as the key writes them. */
export const chordName = (c: Chord, key?: SongKey) =>
  (c.kind === 'none' ? NO_CHORD : `${noteInKey(c.root, key)}${CHORDS[c.kind].suffix}${c.bass === undefined ? '' : `/${noteInKey(c.bass, key)}`}`);

/** The name with # and b, which any program can show. */
export const plainChordName = (c: Chord, key?: SongKey) => chordName(c, key).replace(/♯/g, '#').replace(/♭/g, 'b');

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The chord a name stands for, as chordName or plainChordName writes it; undefined for any other text. */
export function parseChord(text: string): Chord | undefined {
  if (text === NO_CHORD) return makeChord(0, 'none');
  const m = /^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?$/.exec(text);
  if (!m) return undefined;
  const note = (letter: string, sign: string) => wrap(LETTERS[letter] + (!sign ? 0 : '#♯'.includes(sign) ? 1 : -1), 12);
  const suffix = m[3].replace(/b/g, '♭'), kind = CHORD_KINDS.find(k => CHORDS[k].suffix === suffix);
  return kind && makeChord(note(m[1], m[2]), kind, m[4] ? note(m[4], m[5]) : undefined);
}

// ---------------------------------------------------------------------------------------------------
// Notes

/** The lowest pitch of the octave the bass of a chord is played in (G2), and of the one the rest are in (G3). */
const BASS_FROM = 43, REST_FROM = 55;
/** The pitch of a note in the octave that starts at a pitch. */
const within = (note: number, from: number) => from + wrap(note - from, 12);

/**
 * A chord as pitches to play, from the lowest up: its bass, and above it its notes in one and the same octave for every chord, so that
 * the hands hardly move from one to the next. Of four notes or more, the one the bass plays is not played twice, and ninths leave their fifth
 * out as players do: so a chord takes four voices, which is what most instruments have.
 */
export function chordPitches(c: Chord): number[] {
  const notes = CHORDS[c.kind].notes.map(n => (c.root + n) % 12), bass = c.bass ?? c.root;
  if (!notes.length) return [];
  const rest = notes.length > 3 ? notes.filter((n, i) => n !== bass && !(notes.length > 4 && i === 2)) : notes;
  return [within(bass, BASS_FROM), ...rest.map(n => within(n, REST_FROM)).sort((a, b) => a - b)];
}

/** A chord moved some semitones. */
export const transposeChord = <T extends Chord>(c: T, semis: number): T =>
  ({ ...c, root: wrap(c.root + semis, 12), ...(c.bass === undefined ? {} : { bass: wrap(c.bass + semis, 12) }) });

// ---------------------------------------------------------------------------------------------------
// Chords of a key

const TRIADS: readonly ChordKind[] = ['maj', 'min', 'dim', 'aug'];

/** The seven chords made of the notes of a key, one on each of its steps. Pentatonic scales and the blues take those of their major or minor scale. */
export function chordsOfKey({ root, scale }: SongKey): Chord[] {
  const own = SCALES[scale], notes = own.notes.length === 7 ? own.notes : SCALES[own.minor ? 'minor' : 'major'].notes;
  return notes.map((n, i) => {
    const up = (steps: number) => wrap(notes[(i + steps) % 7] - n, 12), third = up(2), fifth = up(4);
    return makeChord((root + n) % 12, TRIADS.find(k => CHORDS[k].notes[1] === third && CHORDS[k].notes[2] === fifth) ?? 'maj');
  });
}

/** A row of chords to start from, one to a bar: semitones above the root of the key, and the kind. */
export interface Progression { id: string; label: string; minor: boolean; chords: readonly (readonly [up: number, kind: ChordKind])[] }

const I = [0, 'maj'] as const, IV = [5, 'maj'] as const, V = [7, 'maj'] as const, vi = [9, 'min'] as const, i = [0, 'min'] as const, iv = [5, 'min'] as const;
const I7 = [0, '7'] as const, IV7 = [5, '7'] as const, V7 = [7, '7'] as const;

/** The progressions, for major and for minor keys. */
export const PROGRESSIONS: readonly Progression[] = [
  { id: 'pop', label: 'Pop anthem', minor: false, chords: [I, V, vi, IV] },
  { id: 'fifties', label: 'Fifties ballad', minor: false, chords: [I, vi, IV, V] },
  { id: 'hopeful', label: 'Hopeful', minor: false, chords: [vi, IV, I, V] },
  { id: 'folk', label: 'Folk song', minor: false, chords: [I, IV, V, I] },
  { id: 'jazz', label: 'Jazz turn', minor: false, chords: [[2, 'm7'], V7, [0, 'maj7'], [0, 'maj7']] },
  { id: 'canon', label: 'Canon', minor: false, chords: [I, V, vi, [4, 'min'], IV, I, IV, V] },
  { id: 'blues', label: 'Twelve-bar blues', minor: false, chords: [I7, I7, I7, I7, IV7, IV7, I7, I7, V7, IV7, I7, V7] },
  { id: 'dark', label: 'Dark pop', minor: true, chords: [i, [8, 'maj'], [3, 'maj'], [10, 'maj']] },
  { id: 'epic', label: 'Epic', minor: true, chords: [i, [10, 'maj'], [8, 'maj'], [10, 'maj']] },
  { id: 'spanish', label: 'Spanish descent', minor: true, chords: [i, [10, 'maj'], [8, 'maj'], V] },
  { id: 'sad', label: 'Sad song', minor: true, chords: [i, iv, V, i] },
  { id: 'night', label: 'Night drive', minor: true, chords: [[8, 'maj7'], [10, 'maj'], [0, 'm7'], [0, 'm7']] },
  { id: 'jazzminor', label: 'Jazz turn', minor: true, chords: [[2, 'm7b5'], V7, [0, 'm7'], [0, 'm7']] },
  { id: 'bluesminor', label: 'Minor blues', minor: true, chords: [[0, 'm7'], [0, 'm7'], [0, 'm7'], [0, 'm7'], [5, 'm7'], [5, 'm7'], [0, 'm7'], [0, 'm7'], [8, '7'], V7, [0, 'm7'], V7] },
];

/** The progressions for a key. */
export const progressionsOf = (key: SongKey) => PROGRESSIONS.filter(p => p.minor === SCALES[key.scale].minor);

/** The chords of a progression in a key. */
export const progressionIn = (p: Progression, key: SongKey): Chord[] => p.chords.map(([up, kind]) => makeChord((key.root + up) % 12, kind));

/** Chords in a row as text, repeated ones counted: "C7 ×4 – F7 ×2". */
export function chordRowText(chords: readonly Chord[], key?: SongKey): string {
  const out: { name: string; times: number }[] = [];
  for (const name of chords.map(c => chordName(c, key))) {
    const last = out[out.length - 1];
    if (last?.name === name) last.times++; else out.push({ name, times: 1 });
  }
  return out.map(({ name, times }) => (times > 1 ? `${name} ×${times}` : name)).join(' – ');
}
