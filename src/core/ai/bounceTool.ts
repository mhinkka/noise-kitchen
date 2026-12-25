// The assistant's tool that turns clips or a track into recordings of themselves. It is a tool of its own and not an operation of edit_song, as the
// sound has to be rendered first, which takes a while. Here are the tool and the check of its input; ai/songBouncer.ts does the work. See decision 125.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { isAudioClip } from '../audioClips';
import type { BounceWhat } from '../bounce';
import { slotPlace } from '../launchGrid';
import type { Song } from '../song';
import { placedClips } from '../timeline';
import { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The most clips recorded in one call, as each takes a while. */
const MOST_CLIPS = 32;

/** The tool. */
export const BOUNCE_TOOL: BetaTool = {
  name: 'record_sound', eager_input_streaming: true,
  description: `Makes new sounds of what the song has. With clips or track, it turns clips of notes, or a whole track, into recordings of how the instrument plays them, which DAWs call bouncing. Use it for what can only be done to sound: chopping a pad with splitClip, setFades, stretching with fitTempo, moving a reverb tail, or a sample for SAMPLER or MULTI made from another instrument. Only to spare the computer, use freeze of edit_song instead, which keeps the notes. With clips, each recording takes the place of its clip on the same track or in the grid, and its notes are gone from the song, so tell the user so; it is longer than the clip where the sound rings on. With track, the recordings go on a new track right below, in the same place in the mix, and the track itself is switched off, not removed. Volume, pan, sends and lines of volume and pan of the track are not in the recording: they work on it as before. Recordings follow the song's tempo and keep their pitch. Not for groups, effect tracks, or instruments with INPUT or LOOPER. With join, recordings of one track become one, with their gaps, fades, volume and pitch in the sound: to tidy up after splitting, or to put a loop made of pieces into the grid with putInScene. Pieces that were only split become the old recording again, without a new sample. The one they become keeps the id of the first. With sliceToKeys, each piece goes on a key of a MULTI, from C2 (pitch 36) up, at most 16, on a new track below with a clip of notes that plays them where they were, so that you can write new beats with the pieces by setNotes; pieces that sound the same share a key, and a recording with more hits is cut at the strongest only. It finds the hits itself. The old track is switched off if it plays nothing else, or else loses the pieces. Tell the user that these keep new samples. It takes from a second to a minute. Returns the ids of the new clips, and of the new track; read_song tells more of them. The user's Undo takes it back with the rest of the answer.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      clips: { type: 'array', items: { type: 'string' }, description: `Ids of clips of notes, on the timeline or in the grid, at most ${MOST_CLIPS}. One of clips, track, join and sliceToKeys is given.` },
      track: { type: 'string', description: 'A track (id or name), to record all it plays.' },
      join: { type: 'array', items: { type: 'string' }, description: 'Ids of two or more recordings on the timeline, one track, to become one.' },
      sliceToKeys: { type: 'array', items: { type: 'string' }, description: 'The id of a recording on the timeline, to cut at its hits, or the ids of pieces of one track that are cut already.' },
    },
  },
};

/** What is asked for. toSlice: recordings whose hits must be found before it is known how they are sliced. */
export type BounceAsk = BounceWhat | { toSlice: readonly string[] };

/** Reads the tool's input for a song. */
export function bounceWhat(s: Song, input: unknown): BounceAsk {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const f = new Fields(input as Record<string, unknown>, BOUNCE_TOOL.name), named = f.has('clips') ? [...new Set(f.strings('clips'))] : undefined, track = f.has('track') ? trackIn(s, f.str('track')).id : undefined;
  const list = (key: string) => (f.has(key) ? [...new Set(f.strings(key))] : undefined), join = list('join'), slice = list('sliceToKeys');
  f.done();
  if ([named, track, join, slice].filter(x => x !== undefined).length !== 1) throw new ToolInputError(`${BOUNCE_TOOL.name} needs either clips or a track, or else join or sliceToKeys, and only one of them.`);
  const given = join ?? slice;
  if (given) {
    for (const id of given) {
      const at = placedClips(s, [id])[0];
      if (!at) throw new ToolInputError(slotPlace(s, id) ? `The clip ${id} is in the grid, where it cannot be cut or joined.` : `There is no clip “${id}”. read_song gives the ids of clips.`);
      if (!isAudioClip(at.clip)) throw new ToolInputError(`The clip ${id} holds notes. Turn it into a recording first, with clips.`);
    }
    if (!given.length || new Set(placedClips(s, given).map(p => p.trackId)).size > 1) throw new ToolInputError('Name recordings of one track.');
    if (join && join.length < 2) throw new ToolInputError('join needs two or more recordings.');
    return join ? { join } : { toSlice: slice! };
  }
  if (!named) return { track: track! };
  if (!named.length || named.length > MOST_CLIPS) throw new ToolInputError(`Name from 1 to ${MOST_CLIPS} clips.`);
  for (const id of named) {
    const clip = placedClips(s, [id])[0]?.clip ?? slotPlace(s, id)?.clip;
    if (!clip) throw new ToolInputError(`There is no clip “${id}”. read_song gives the ids of clips.`);
    if (clip.kind !== 'notes') throw new ToolInputError(`The clip ${id} is a recording already.`);
  }
  return { clips: named };
}
