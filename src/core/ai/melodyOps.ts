// The melody of a recording for the assistant: what analyze_sound tells of it, and the operation of edit_song that writes it as notes, so that Claude
// need not copy them one by one. The melody is found by core/analysis/melody.ts and put on the beats by core/melodyBeats.ts. See decision 99.
import { barAt, barLineFrom, beatOfBar } from '../bars';
import type { Melody, MelodyNote } from '../analysis/melody';
import { MOST_HEARD } from '../analysis/melody';
import { melodyNotes, melodyTempo } from '../melodyBeats';
import { keyName, likelyKeys, pitchName } from '../scales';
import { makeClip, MAX_BPM, MIN_BPM, putClip, trackName, type Song, type Track } from '../song';
import type { Fields } from './opFields';
import type { KnownSample } from './sampleOps';
import { ToolInputError } from './toolInput';

/** The most notes told one by one; the rest are written with addMelody all the same. */
const TOLD = 150;

/** From this share of the time on, a voice is said to slide, and from so many semitones between its lowest and highest note, to leap. */
const SLIDES = 0.25, WIDE = 24;

/** What is told of a melody. */
export function melodyFacts({ notes, tuning, slides, heard }: Melody) {
  const cents = Math.round((tuning ?? 0) * 100), pitches = notes.map(n => n.pitch), low = Math.min(...pitches), high = Math.max(...pitches), unsure = notes.filter(n => !n.sure).length;
  const one = (n: MelodyNote) => `${n.at.toFixed(2)} ${n.secs.toFixed(2)} ${pitchName(n.pitch)}${n.sure ? '' : '?'}`;
  return {
    notes: `${notes.length}${unsure ? `, of which ${unsure} not sure (?)` : ''}`,
    tempo: `about ${melodyTempo(notes)} bpm: a guess, and half or double that fits as well`,
    likelyKeys: likelyKeys(notes.map(n => ({ pitch: n.pitch, length: n.secs }))).map(keyName).join(', '),
    ...(Math.abs(cents) >= 10 ? { tuning: `all of it ${Math.abs(cents)} cents ${cents > 0 ? 'sharp' : 'flat'}, left out of the notes` } : tuning === null ? { tuning: 'none: its notes lie anywhere between those of the keyboard, so it is neither sharp nor flat' } : {}),
    range: `${pitchName(low)} to ${pitchName(high)}`,
    ...(slides >= SLIDES ? { slides: `the pitch slides ${Math.round(slides * 100)}% of the time: calls, swoops or speech rather than held notes. The notes are where it stops or turns, so they are a sketch of its shape, and so are the tempo and the keys` } : {}),
    ...(high - low >= WIDE ? { leaps: 'the voice itself goes this far, as falsetto and calls do: the octaves of sure notes are as heard, not mistakes. For a tune, transpose by octaves into one range' } : {}),
    startLengthNote: notes.slice(0, TOLD).map(one).join(', ') + (notes.length > TOLD ? ` and ${notes.length - TOLD} more` : ''),
    ...(heard >= MOST_HEARD ? { only: `the first ${MOST_HEARD} s were followed` } : {}),
    toWriteIt: 'addMelody of edit_song writes these notes on the beats; do not copy them by hand',
  };
}

/** Applies addMelody: the song with a clip of the melody, what it did, and the clip's id. */
export function applyMelodyOp(s: Song, t: Track, f: Fields, sample: KnownSample, melody: Melody | undefined): { song: Song; text: string; clip: string; bar: number } {
  if (!melody) throw new ToolInputError(`No melody of “${sample.name}” is known: call analyze_sound with this sample first. If it tells of no melody, none could be followed.`);
  const bar = f.num('bar', 1, 10_000), from = f.optNum('from', 0, 1e5) ?? 0, to = f.optNum('to', 0, 1e5) ?? Infinity;
  const given = f.optNum('bpm', MIN_BPM, MAX_BPM), grid = f.optNum('snap', 0, 4) ?? 0.25, up = f.optNum('transpose', -48, 48) ?? 0;
  if (!Number.isInteger(up)) throw new ToolInputError('“transpose” must be whole semitones.');
  if (grid && grid < 1 / 8 - 1e-6) throw new ToolInputError('“snap” must be 0, or from 0.125 to 4 beats.');
  const heard = melody.notes.filter(n => n.at >= from && n.at < to);
  if (!heard.length) throw new ToolInputError(`No note of the melody starts from ${from} s to ${to === Infinity ? 'its end' : `${to} s`}.`);
  const bpm = given ?? melodyTempo(heard), at = beatOfBar(s, bar), start = barAt(s, at).start;
  const notes = melodyNotes(heard, { bpm, grid, up }).map(n => ({ ...n, start: n.start + at - start }));
  if (!notes.length) throw new ToolInputError('Moved so far, no note is left in range.');
  const end = Math.max(...notes.map(n => n.start + n.length)), clip = makeClip(start, Math.max(barAt(s, start).end, barLineFrom(s, start + end)) - start, notes);
  return { song: putClip(s, t.id, clip), text: `Wrote the melody of “${sample.name}” to “${trackName(t)}” at bar ${bar}: ${notes.length} notes, as sung at ${Math.round(bpm)} bpm`, clip: clip.id, bar };
}
