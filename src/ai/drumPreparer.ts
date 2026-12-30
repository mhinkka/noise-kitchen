// Records the notes of instruments that the assistant puts on drums of KIT, before its edit runs: an edit is one step that waits for nothing, and finds them
// as samples of this browser. Which they are is told by core/ai/kitOps.ts. See decision 236.
import { MOST_RECORDED, wantedDrums, type WantedDrum } from '../core/ai/kitOps';
import type { EditWorld } from '../core/ai/operations';
import type { ToolOutcome } from '../core/ai/toolOutcome';

/** What does the work (Strategy), so that tests need no audio. */
export interface PreparerParts { instrument: EditWorld['instrument']; record(d: WantedDrum): Promise<unknown> }

/** Does the recording. */
export class DrumPreparer {
  constructor(private readonly parts: PreparerParts) {}

  /** Records what the input of edit_instrument needs, one after another. What to say instead of making the edit, if it cannot be. */
  async prepare(input: unknown, signal: AbortSignal): Promise<ToolOutcome | undefined> {
    const wanted = wantedDrums((input as { operations?: unknown } | null)?.operations, this.parts);
    if (wanted.length > MOST_RECORDED) return { text: `At most ${MOST_RECORDED} notes of instruments can be put on drums in one call, and this asks for ${wanted.length}. Nothing was changed.`, error: true };
    for (const d of wanted) {
      // One that fails is told of by the edit, which does not find its sample
      await this.parts.record(d).catch(() => null);
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
    }
    return undefined;
  }
}
