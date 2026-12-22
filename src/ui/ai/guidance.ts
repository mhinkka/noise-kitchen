// What the user sends while the assistant works: it waits here until the loop can hand it over, which is at the next tool result, or as a
// question of its own once the answer ends. Until then the user can take it back (an Observer store). See decision 73.

/** One message that waits. */
export interface Waiting { id: number; text: string }

/** The messages that wait, the oldest first. */
export class GuidanceQueue {
  #waiting: readonly Waiting[] = [];
  #lastId = 0;
  readonly #listeners = new Set<() => void>();

  /** The messages waiting now. */
  get waiting(): readonly Waiting[] { return this.#waiting; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Adds a message. An empty one is not added. */
  add(text: string) {
    const t = text.trim();
    if (t) this.#set([...this.#waiting, { id: ++this.#lastId, text: t }]);
  }

  /** Takes all that waits as one text, or '' when nothing does, or when it would be longer than max characters: then it goes on waiting. */
  take(max = Infinity): string {
    const text = this.#waiting.map(w => w.text).join('\n\n');
    if (!text || text.length > max) return '';
    this.#set([]);
    return text;
  }

  /** Takes back one message, if it still waits. */
  takeBack(id: number): string {
    const w = this.#waiting.find(x => x.id === id);
    if (w) this.#set(this.#waiting.filter(x => x !== w));
    return w?.text ?? '';
  }

  #set(w: readonly Waiting[]) { this.#waiting = w; this.#listeners.forEach(fn => fn()); }
}
