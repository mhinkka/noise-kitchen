// Turns clips or a track into recordings for the assistant (core/ai/bounceTool.ts): renders them first, and puts them into the song within the
// answer's one undo step, like any other edit. See decision 125.
import { bounce, type BounceWork } from '../audio/bouncer';
import { bounceLabel, BounceRefused, withBounced } from '../core/bounce';
import { bounceWhat } from '../core/ai/bounceTool';
import { ToolInputError } from '../core/ai/toolInput';
import type { ToolOutcome } from '../core/ai/toolOutcome';
import type { Song } from '../core/song';
import { allClips } from '../core/slots';
import type { SongEditor } from './songEditor';

/** Makes the recordings, one tool call at a time. */
export class SongBouncer {
  constructor(private readonly work: BounceWork, private readonly editor: Pick<SongEditor, 'apply'>, private readonly song: () => Song) {}

  /** Runs the tool. */
  async run(input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    try {
      const what = bounceWhat(this.song(), input), { made, warning } = await bounce(this.song(), what, this.work, () => {}, () => signal.aborted);
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      return await this.editor.apply(() => {
        const before = this.song(), song = withBounced(before, what, made), had = new Set(before.tracks.flatMap(t => allClips(t).map(c => c.id)));
        if (song === before) throw new ToolInputError('What was to be recorded is not in the song any more.');
        const clips = song.tracks.flatMap(t => allClips(t).filter(c => !had.has(c.id)).map(clip => ({ track: t.id, clip }))), track = song.tracks.find(t => !before.tracks.some(x => x.id === t.id));
        return {
          changes: [{ text: `${bounceLabel(before, what)}${warning ? ` (${warning})` : ''}`, track: track?.id ?? clips[0]?.track, ...(clips.length === 1 ? { clip: clips[0].clip.id } : {}) }],
          made: { ...(track ? { track: track.id } : {}), ...Object.fromEntries(clips.map(({ clip }, i) => [`recording ${i + 1}`, clip.id])) },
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
