// Runs the assistant's edit_song and edit_instrument within one transaction per answer: the first edit of an answer opens it, so that a
// question that only reads never holds the song, and the answer's end commits it as one undo step labelled with what was done. While it
// is open the song is locked against the user's hand (assistantVeil.tsx). See decision 51. For an improvement of the song (improver.ts) it is
// open from the start, under a rule that every edit must keep (decision 69).
import { answerLabel, runEdit } from '../../core/ai/editTools';
import type { EditRule } from '../../core/ai/keepRule';
import type { Change, EditWorld } from '../../core/ai/operations';
import { ToolInputError } from '../../core/ai/toolInput';
import { withTrackNames } from '../../core/ai/workGroups';
import { trackName, type Song } from '../../core/song';
import type { ToolOutcome } from './assistantLoop';

/**
 * Work that has been checked and planned, ready to be done: what it will change, the ids of what it will make, and doing it. carryOut may
 * change the song through setSong, or through the app (a song opened, a deed recorded): either way, it is part of the answer's step.
 */
export interface Ready { changes: Change[]; made?: Record<string, string>; carryOut(setSong: (s: Song) => void): void }

/** What the editor reads and changes of the app. */
export interface EditSource {
  song(): Song;
  /** The track on the rack, which edit_instrument changes when it names none. */
  shownTrack(): string;
  world(): EditWorld;
  /** Sets the song; in the transaction, this is part of the answer's one step. */
  setSong(s: Song, label: string): void;
  openTransaction(): void;
  commit(label: string): void;
  /** Resolves once the app has drawn the change. */
  rendered(): Promise<void>;
}

/** The answer's edits: their changes so far, and whether its transaction is open. */
export class SongEditor {
  #changes: Change[] = [];
  #open = false;
  #rule: EditRule | null = null;

  constructor(private readonly app: EditSource) {}

  /** Whether the answer's edits must keep a rule. */
  get ruled() { return this.#rule !== null; }

  /** Opens the transaction at once, for an answer whose edits must all keep a rule: the song stays as it is but for them, until ended(). */
  begin(rule: EditRule) {
    this.#rule = rule;
    this.#hold();
  }

  /** Runs one edit tool. A wrong input changes nothing and is said back to Claude. */
  run(name: string, input: unknown): Promise<ToolOutcome> {
    return this.apply(() => {
      const r = runEdit(name, input, this.app.song(), this.app.shownTrack(), this.app.world());
      const song = this.#rule ? this.#rule(r.song) : r.song;
      return { changes: r.changes, made: r.made, carryOut: set => set(song) };
    });
  }

  /** Plans work, and once it is checked, does it within the answer's transaction. A ToolInputError from either is said back to Claude. */
  async apply(plan: () => Ready): Promise<ToolOutcome> {
    try {
      const r = plan(), before = this.app.song();
      this.#hold();
      this.#changes.push(...r.changes);
      r.carryOut(s => this.app.setSong(s, answerLabel(r.changes)));
      await this.app.rendered();
      // A track taken away is named as it was before
      const nameOf = (id: string) => { const t = [...this.app.song().tracks, ...before.tracks].find(x => x.id === id); return t && trackName(t); };
      return {
        text: JSON.stringify({ done: r.changes.map(c => c.text), ...(r.made && Object.keys(r.made).length ? { idsOfWhatWasMade: r.made } : {}) }),
        error: false, chip: '', changes: withTrackNames(r.changes, nameOf),
      };
    } catch (e) {
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      throw e;
    }
  }

  /** Ends the answer: what it changed becomes one undo step. */
  ended() {
    if (this.#open) this.app.commit(answerLabel(this.#changes));
    this.#open = false;
    this.#rule = null;
    this.#changes = [];
  }

  /** Opens the transaction, unless it is open. */
  #hold() {
    if (this.#open) return;
    this.app.openTransaction();
    this.#open = true;
  }
}
