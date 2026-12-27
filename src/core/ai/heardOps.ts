// The music heard in a recording for the assistant: what analyze_sound tells of its tempo, bars, key and chords, and the operation of edit_song that makes
// the song fit it. The music is heard by core/analysis/musicHeard.ts, and the song made by core/heardSong.ts. See decision 159.
import { countedAs, type MusicHeard } from '../analysis/musicHeard';
import { isAudioClip } from '../audioClips';
import { heardChords, whyNotHeard, withHeard } from '../heardSong';
import { keyName, parseKey } from '../scales';
import { movedKey } from '../songKey';
import { trackName, type Clip, type Song, type Track } from '../song';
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
