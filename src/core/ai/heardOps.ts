// The music heard in a recording for the assistant: what analyze_sound tells of its tempo, bars, key and chords, and of its drums and bass, and the operations
// of edit_song that make the song fit it and write its drums or bass as notes. The music is heard by core/analysis/musicHeard.ts, and the song made by core/heardSong.ts. See decisions 159 and 160.
import { countedAs, type MusicHeard } from '../analysis/musicHeard';
import type { DrumHit } from '../analysis/drumsHeard';
import { bassPart, DRUM_ROWS, drumPart, wayAt } from '../analysis/partsHeard';
import { isAudioClip } from '../audioClips';
import { heardChords, whyNotHeard, withHeard } from '../heardSong';
import { clipOverRecording } from '../melodyBeats';
import { keyName, parseKey, pitchName } from '../scales';
import { movedKey } from '../songKey';
import { putClip, trackName, type Clip, type Song, type Track } from '../song';
import { barNumberAt } from '../bars';
import type { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** How many bars of chords are told, and how near a tempo given must be to one that was heard, as a share. */
const MOST_BARS = 120, SAME = 0.02;

/** What is told of the music. */
export function musicFacts({ ways, sure }: MusicHeard) {
  if (!ways.length) return 'no beat that comes back evenly';
  const [{ beat, harmony }] = ways, key = harmony.keys[0]?.key;
  return {
    tempo: `${beat.bpm.toFixed(1)} bpm (${sure ? 'sure' : 'not sure'}); others that fit: ${ways.slice(1).map(w => w.beat.bpm.toFixed(1)).join(', ') || 'none'}`,
    bars: `${beat.perBar} beats each, the first whole one at ${beat.at[beat.first].toFixed(2)} s (a guess: they may begin half a beat or a beat off)`,
    keys: harmony.keys.slice(0, 3).map(k => `${keyName(k.key)} ${k.score.toFixed(2)}`).join(', '),
    chordsByBar: heardChords(ways[0], { key, most: MOST_BARS }),
  };
}

/** How many notes of the bass are told, and in what share of the bars a drum must be struck to show in its pattern, always and often. */
const BASS_TOLD = 64, ALWAYS = 0.75, OFTEN = 0.4;

/** What is told of the drums and the bass. */
export function partFacts({ course, ways: [way] }: MusicHeard, hits: readonly DrumHit[] | undefined) {
  if (!way) return {};
  const { rows } = drumPart(hits ?? [], way.beat), { notes } = bassPart(course, way.beat);
  return {
    drums: rows.length ? Object.fromEntries(rows.map(r => [DRUM_ROWS[r.row], r.sure ? `${r.hits.length} times, by sixteenths of the bar (X most bars, x often): ${r.pattern.map(v => (v >= ALWAYS ? 'X' : v >= OFTEN ? 'x' : '.')).join('')}` : `${r.hits.length} times, not sure: left out`])) : 'none found',
    bass: notes.length ? `${notes.length} notes, a draft; at length note: ${notes.slice(0, BASS_TOLD).map(n => `${n.at.toFixed(2)} ${n.secs.toFixed(2)} ${pitchName(n.pitch)}`).join(', ')}${notes.length > BASS_TOLD ? ' …' : ''}` : 'none that stands out',
    toWriteThem: 'addPart of edit_song writes the drums or the bass as notes over the recording; do not copy them by hand',
  };
}

/** Applies addPart: writes the drums or the bass of a clip's recording over it, on the track t. */
export function applyPartOp(s: Song, clip: Clip, t: Track, f: Fields, { music, drums }: { music?(sample: string): MusicHeard | undefined; drums?(sample: string): readonly DrumHit[] | undefined }): { song: Song; text: string; clip: string } {
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes, not a recording.`);
  const part = f.str('part'), { sample, bpm } = clip.audio, heard = music?.(sample), way = heard && wayAt(heard, bpm), hits = drums?.(sample);
  if (part !== 'drums' && part !== 'bass') throw new ToolInputError('“part” must be "drums" or "bass".');
  if (!way || (part === 'drums' && !hits)) throw new ToolInputError(heard && !way ? 'No beat was found in it, so its parts cannot be written.' : `Nothing is known of the parts of the sample ${sample}: call analyze_sound with it first. It must be 6 seconds or longer.`);
  const notes = part === 'drums' ? drumPart(hits!, way.beat).notes : bassPart(heard.course, way.beat).notes, made = notes.length ? clipOverRecording(clip, { notes, drums: part === 'drums' }, s) : undefined;
  if (!made) throw new ToolInputError(`No ${part} that could be written ${part === 'drums' ? 'were' : 'was'} found in what the clip plays.`);
  return { song: putClip(s, t.id, made), text: `Wrote the ${part} of a recording to “${trackName(t)}”: ${made.notes.length} notes`, clip: made.id };
}

/** Applies useHeard to a clip. */
export function heardMusic(s: Song, track: Track, clip: Clip, f: Fields, music?: (sample: string) => MusicHeard | undefined): { song: Song; text: string; made: string[] } {
  const why = whyNotHeard(clip);
  if (why || !isAudioClip(clip)) throw new ToolInputError(`The song cannot be made to fit the clip ${clip.id}. ${why}`);
  const heard = music?.(clip.audio.sample), bpm = f.optNum('bpm', 20, 400), perBar = f.optWhole('beatsPerBar', 2, 7), halves = f.optWhole('later', -14, 14) ?? 0, named = f.optStr('key'), chords = f.optBool('chords') ?? true;
  if (!heard) throw new ToolInputError(`Nothing is known of the music in the sample ${clip.audio.sample}: call analyze_sound with it first. It must be 6 seconds or longer.`);
  const told = heard.ways.map(w => w.beat.bpm), base = bpm === undefined ? heard.ways[0] : heard.ways.find(w => Math.abs(w.beat.bpm / bpm - 1) < SAME);
  if (!base) throw new ToolInputError(told.length ? `“bpm” must be one of the tempos heard: ${told.map(t => t.toFixed(1)).join(', ')}.` : 'No beat was found in it.');
  const way = halves || (perBar && perBar !== base.beat.perBar) ? countedAs(heard.course, base, { halves, perBar }) : base;
  const given = named && named !== 'none' ? parseKey(named) : undefined;
  if (named && named !== 'none' && !given) throw new ToolInputError('“key” must be a key such as "A minor", or "none".');
  const done = withHeard(s, clip.id, { way, key: named ? given : movedKey(way.harmony.keys[0]?.key, Math.round(clip.audio.semis ?? 0)), chords })!;
  return { song: done.song, made: [], text: `Made the song fit a recording on “${trackName(track)}”: ${done.bpm.toFixed(1)} bpm${done.changes ? ` with ${done.changes} tempo changes` : ''}, its first whole bar at bar ${barNumberAt(done.song, done.bar)}` };
}
