// The assistant's tool that turns clips or a track into recordings of themselves. It is a tool of its own and not an operation of edit_song, as the
// sound has to be rendered first, which takes a while. Here are the tool and the check of its input; ai/songBouncer.ts does the work. See decision 125.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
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
  description: `Turns clips of notes, or a whole track, into recordings of how the instrument plays them, which DAWs call bouncing. Use it for what can only be done to sound: chopping a pad with splitClip, setFades, stretching with fitTempo, moving a reverb tail, or a sample for SAMPLER or MULTI made from another instrument. Only to spare the computer, use freeze of edit_song instead, which keeps the notes. With clips, each recording takes the place of its clip on the same track or in the grid, and its notes are gone from the song, so tell the user so; it is longer than the clip where the sound rings on. With track, the recordings go on a new track right below, in the same place in the mix, and the track itself is switched off, not removed. Volume, pan, sends and lines of volume and pan of the track are not in the recording: they work on it as before. Recordings follow the song's tempo and keep their pitch. Not for groups, effect tracks, or instruments with INPUT or LOOPER. It takes from a second to a minute. Returns the ids of the new clips, and of the new track; read_song tells more of them. The user's Undo takes it back with the rest of the answer.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      clips: { type: 'array', items: { type: 'string' }, description: `Ids of clips of notes, on the timeline or in the grid, at most ${MOST_CLIPS}. Either these or track.` },
      track: { type: 'string', description: 'A track (id or name), to record all it plays.' },
    },
  },
};

/** Reads the tool's input for a song. */
export function bounceWhat(s: Song, input: unknown): BounceWhat {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const f = new Fields(input as Record<string, unknown>, BOUNCE_TOOL.name), named = f.has('clips') ? [...new Set(f.strings('clips'))] : undefined, track = f.has('track') ? trackIn(s, f.str('track')).id : undefined;
  f.done();
  if (!named === !track) throw new ToolInputError(`${BOUNCE_TOOL.name} needs either clips or a track.`);
  if (!named) return { track: track! };
  if (!named.length || named.length > MOST_CLIPS) throw new ToolInputError(`Name from 1 to ${MOST_CLIPS} clips.`);
  for (const id of named) {
    const clip = placedClips(s, [id])[0]?.clip ?? slotPlace(s, id)?.clip;
    if (!clip) throw new ToolInputError(`There is no clip “${id}”. read_song gives the ids of clips.`);
    if (clip.kind !== 'notes') throw new ToolInputError(`The clip ${id} is a recording already.`);
  }
  return { clips: named };
}
