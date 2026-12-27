// Has the assistant improve a song just opened from a MIDI or tracker file, or the song at hand: the passes of core/ai/improve.ts, one after another in the panel, as one
// undo step, under the rule that keeps what must stay (core/ai/keepRule.ts). The song is locked from the first pass
// to the last, also between edits, as the rule compares it with the song as it was. See decisions 69 and 150.
import { improvePasses, tidyWish, type ImprovedFile } from '../../core/ai/improve';
import { KeepRule, type ImproveLevel } from '../../core/ai/keepRule';
import type { TrackOrigin } from '../../core/ai/songDigest';
import type { Song } from '../../core/song';
import type { AssistantLoop } from './assistantLoop';
import type { SongEditor } from '../../ai/songEditor';

/** What the user asked for. file: what is modified, the song at hand or one just opened; tracks: what is known of each track of the song, in order; savedAs: the name its original was saved under, if it was. */
export interface Improvement { file: ImprovedFile; level: ImproveLevel; wish: string; tracks: readonly TrackOrigin[]; savedAs?: string; /** For a song rebuilt from a recording: the clip that plays that. */ clip?: string }

/** What the improver needs of the app. */
export interface ImproverParts {
  loop: Pick<AssistantLoop, 'run' | 'running'>; editor: Pick<SongEditor, 'begin'>;
  song(): Song;
  /** Resolves once the app has drawn a change. */
  rendered(): Promise<void>;
  /** The instruments to choose from, as text. */
  instruments(): string;
  /** What was measured of the samples a song's instruments play and, for the song at hand, of its own samples and recordings: a line for each. */
  samples(s: Song, file: ImprovedFile): Promise<string[]>;
}

/** How many times the app may draw before the song opened must be there. */
const DRAWS = 20;

/** What the panel says after the last pass. */
const closing = (file: ImprovedFile, savedAs?: string) => `Undo brings back the song as it was${file === 'song' ? ' before this' : file === 'recording' ? ' rebuilt' : ' opened'}, and Redo this version.${savedAs
  ? ` The original is also in the Song menu, as “${savedAs}”. Save this version too, to go on comparing them after a reload.` : ''}`;

/** Improves a song: the one at hand, or one just opened, as it was opened and with its own ids. */
export class SongImprover {
  constructor(private readonly app: ImproverParts) {}

  /** Runs the passes to their end. Does nothing if another answer runs, or the song is no longer there. */
  async improve(opened: Song, how: Improvement): Promise<void> {
    const there = () => { const { tracks } = this.app.song(); return opened.tracks.every(t => tracks.some(x => x.id === t.id)); };
    for (let i = 0; i < DRAWS && !there(); i++) await this.app.rendered();
    if (!there() || this.app.loop.running) return;
    const wish = tidyWish(how.wish), origins = new Map(opened.tracks.map((t, i) => [t.id, how.tracks[i]]));
    const kept = opened.tracks.filter((_, i) => how.tracks[i]?.byHand || how.tracks[i]?.ownSamples).map(t => t.id);
    this.app.editor.begin(new KeepRule(this.app.song(), how.level, kept, wish).rule);
    // Samples often have names that say nothing: what they sound like is told instead. Those of a MIDI file's instruments are the app's
    const samples = how.file === 'midi' ? [] : await this.app.samples(opened, how.file).catch(() => []);
    const passes = improvePasses({ file: how.file, level: how.level, wish, origins, instruments: this.app.instruments(), samples, clip: how.clip });
    await this.app.loop.run(passes.map((p, i) => ({
      shown: p.shown, sent: () => p.sent(this.app.song()), ...(i === passes.length - 1 ? { closing: closing(how.file, how.savedAs) } : {}),
    })));
  }
}
