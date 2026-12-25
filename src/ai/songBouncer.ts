// Turns clips or a track into recordings for the assistant (core/ai/bounceTool.ts): renders them first, and puts them into the song within the
// answer's one undo step, like any other edit. See decision 125.
import { bounce, type BounceWork } from '../audio/bouncer';
import { bounceLabel, BounceRefused, withBounced, type BounceWhat } from '../core/bounce';
import { bounceWhat, type BounceAsk } from '../core/ai/bounceTool';
import { joinsOf, wholeAgain } from '../core/joinClips';
import type { Hit } from '../core/onsets';
import { planSlices } from '../core/slices';
import { ToolInputError } from '../core/ai/toolInput';
import type { ToolOutcome } from '../core/ai/toolOutcome';
import type { Song } from '../core/song';
import { allClips } from '../core/slots';
import { placedClips } from '../core/timeline';
import type { SongEditor } from './songEditor';

/** Makes the recordings, one tool call at a time. */
export class SongBouncer {
  constructor(private readonly work: BounceWork, private readonly editor: Pick<SongEditor, 'apply'>, private readonly song: () => Song,
    /** Finds the hits of samples. */
    private readonly hits: (samples: readonly string[]) => Promise<(sample: string) => readonly Hit[]>) {}

  /** What is to be made, once the hits it needs are found. */
  async #whatOf(ask: BounceAsk): Promise<BounceWhat> {
    if (!('toSlice' in ask)) return ask;
    const hits = await this.hits(placedClips(this.song(), ask.toSlice).flatMap(p => p.clip.audio?.sample ?? [])), slice = planSlices(this.song(), ask.toSlice, hits);
    if (typeof slice === 'string') throw new BounceRefused(slice);
    return { slice };
  }

  /** Runs the tool. */
  async run(input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    try {
      const what = await this.#whatOf(bounceWhat(this.song(), input)), whole = 'join' in what ? wholeAgain(this.song(), what.join) : undefined;
      const { made, warning } = whole ? { made: new Map(), warning: undefined } : await bounce(this.song(), what, this.work, () => {}, () => signal.aborted);
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      return await this.editor.apply(() => {
        const before = this.song(), song = whole ?? withBounced(before, what, made);
        // What clips were joined into goes on under the id of the first
        const joined = 'join' in what ? joinsOf(before, what.join).map(j => j.clips[0].id) : [], had = new Set(before.tracks.flatMap(t => allClips(t).map(c => c.id)).filter(id => !joined.includes(id)));
        if (song === before) throw new ToolInputError('What was to be recorded is not in the song any more.');
        const clips = song.tracks.flatMap(t => allClips(t).filter(c => !had.has(c.id)).map(clip => ({ track: t.id, clip }))), track = song.tracks.find(t => !before.tracks.some(x => x.id === t.id));
        return {
          changes: [{ text: `${bounceLabel(before, what)}${warning ? ` (${warning})` : ''}`, track: track?.id ?? clips[0]?.track, ...(clips.length === 1 ? { clip: clips[0].clip.id } : {}) }],
          made: { ...(track ? { track: track.id } : {}), ...Object.fromEntries(clips.map(({ clip }, i) => [clip.kind === 'notes' ? 'notes' : `recording ${i + 1}`, clip.id])) },
          carryOut: set => set(song),
        };
      });
    } catch (e) {
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      if (e instanceof ToolInputError || e instanceof BounceRefused) return { text: e.message, error: true };
      return { text: `The recording could not be made here${e instanceof Error && e.message ? ` (${e.message})` : ''}. Go on without.`, error: true };
    }
  }
}
