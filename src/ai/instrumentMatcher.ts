// Matches instruments to recorded sounds for the assistant (core/ai/matchTool.ts): searches first, and puts what it found into the song within the answer's one
// undo step, like any other edit. See decision 162.
import type { MatchAsked } from '../audio/soundMatcher';
import { matchAsked, matchedText } from '../core/ai/matchTool';
import { ToolInputError } from '../core/ai/toolInput';
import type { ToolOutcome } from '../core/ai/toolOutcome';
import { instrumentName } from '../core/instrumentInfo';
import { swapInstrument, trackName, updateInstrument, type Song } from '../core/song';
import type { Match, MatchStart, MatchWork } from '../core/soundMatch';
import { freshIds } from '../core/patch';
import type { Patch } from '../core/types';
import type { SongEditor } from './songEditor';
import type { AnalystParts } from './soundAnalyst';

/** What does the work (Strategy), so that tests need no audio. */
export interface MatcherParts extends Pick<AnalystParts, 'list' | 'sound' | 'now'> {
  match(asked: MatchAsked, more: Pick<MatchWork, 'stopped'> & { secs: number }): Promise<Match | null>;
  /** A saved or built-in instrument by name. */
  instrument(name: string): Patch | undefined;
}

/** How long a search may take, in seconds, as claude.ai gives a tool 150, and how many notes it plays at most. */
const SECS = 80, TRIES = 500;

/** Runs the tool. */
export class InstrumentMatcher {
  constructor(private readonly parts: MatcherParts, private readonly editor: Pick<SongEditor, 'apply'>, private readonly song: () => Song) {}

  async run(input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    try {
      const { track, like, pitch, startFrom, only } = matchAsked(this.song(), input), key = like.sample.trim().toLowerCase(), all = this.parts.list();
      const sample = all.find(x => x.id.toLowerCase() === key) ?? all.find(x => x.name.trim().toLowerCase() === key), sound = sample && await this.parts.sound(sample.id, like.from, like.to);
      if (!sound) throw new ToolInputError(sample ? `“${sample.name}” has no sound in those seconds.` : `The sample “${like.sample}” is not in this browser. list_saved lists those that are.`);
      const own: MatchStart = { name: instrumentName(track.instrument), patch: track.instrument }, starts = startFrom?.map(name => this.#start(name, own)) ?? [own];
      const began = this.parts.now(), late = () => this.parts.now() - began > SECS * 1000;
      const m = await this.parts.match({ sound, pitch, starts, tries: TRIES, only }, { secs: SECS, stopped: () => signal.aborted });
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      if (!m) throw new ToolInputError('Nothing could be compared: those seconds of the sample are silent, or the instrument makes no sound with a single note. Try the note with analyze_sound.');
      const other = m.from !== own, told = matchedText(m, other, late()), what = `Matched “${m.from.name}” on ${trackName(track)} to “${sample!.name}”: ${m.before.score} → ${m.now.score} of 100 alike`;
      if (!m.turned.length && !other) return { text: told, error: false, chip: what };
      const done = await this.editor.apply(() => {
        if (!this.song().tracks.some(t => t.id === track.id)) throw new ToolInputError('That track is not in the song any more.');
        return { changes: [{ text: what, track: track.id }], carryOut: set => set(other ? swapInstrument(this.song(), track.id, { ...freshIds(m.patch), name: m.from.name }) : updateInstrument(this.song(), track.id, () => m.patch)) };
      });
      return done.error ? done : { ...done, text: `${told}${other ? '\nIts modules have new ids: read_instrument tells them.' : ''}` };
    } catch (e) {
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      return { text: 'The notes could not be played here: the instrument is too heavy for this computer, or the browser cannot do it. Go on without.', error: true };
    }
  }

  #start(name: string, own: MatchStart): MatchStart {
    if (name.trim().toLowerCase() === 'own') return own;
    const patch = this.parts.instrument(name);
    if (!patch) throw new ToolInputError(`There is no instrument “${name}”. list_saved lists those there are.`);
    return { name: patch.name ?? name, patch };
  }
}
