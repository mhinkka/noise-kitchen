// What the user sends while the assistant works: it waits here until the loop can hand it over, which is at the next tool result, or as a
// question of its own once the answer ends. Until then the user can take it back (an Observer store). See decision 73.
import { isBinary, type Attached, type Said } from '../../core/ai/attachments';

/** One message that waits. */
export interface Waiting extends Said { id: number }

/** The least room a file needs to be worth sending, in characters. */
const FILE_ROOM = 1000;

/** The messages that wait, the oldest first. */
export class GuidanceQueue {
  #waiting: readonly Waiting[] = [];
  #lastId = 0;
  readonly #listeners = new Set<() => void>();

  /** The messages waiting now. */
  get waiting(): readonly Waiting[] { return this.#waiting; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Adds a message. One without words is not added. */
  add(text: string, files: readonly Attached[] = []) {
    const t = text.trim();
    if (t) this.#set([...this.#waiting, { id: ++this.#lastId, text: t, files }]);
  }

  /**
   * Takes all that waits as one message, or null when nothing does. max: it can be handed over only as a text of so many characters; what
   * is longer, or has a picture or a PDF file, goes on waiting.
   */
  take(max?: number): Said | null {
    const text = this.#waiting.map(w => w.text).join('\n\n'), files = this.#waiting.flatMap(w => w.files);
    if (!text || (max !== undefined && (files.some(isBinary) || text.length + files.length * FILE_ROOM > max))) return null;
    this.#set([]);
    return { text, files };
  }

  /** Takes back one message, if it still waits. */
  takeBack(id: number): Said | null {
    const w = this.#waiting.find(x => x.id === id);
    if (!w) return null;
    this.#set(this.#waiting.filter(x => x !== w));
    return { text: w.text, files: w.files };
  }

  #set(w: readonly Waiting[]) { this.#waiting = w; this.#listeners.forEach(fn => fn()); }
}
