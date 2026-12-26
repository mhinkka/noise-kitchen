// Which wavetables the audio thread of each audio context has been given. The voices of all WAVE modules there share one copy, so a table is sent
// once, and again only to a voice that says it is gone: the audio thread lets go of a table that no voice uses (see waveDsp.ts).

/** Tells when a table must be sent. */
export class TableBank {
  /** When each table was last sent to a context, in milliseconds. */
  private readonly sent = new WeakMap<object, Map<string, number>>();
  /** now: a clock. */
  constructor(private readonly now: () => number = () => performance.now()) {}

  private of(ctx: object) {
    let m = this.sent.get(ctx);
    if (!m) this.sent.set(ctx, (m = new Map()));
    return m;
  }

  /** Whether a voice about to play a table must bring it along, as the first there. Then it counts as sent. */
  isFirst(ctx: object, key: string): boolean {
    const m = this.of(ctx);
    if (m.has(key)) return false;
    m.set(key, this.now());
    return true;
  }

  /** Whether to send a table to a voice that asks for it. Several ask at about the same time, and what one gets is there for all. */
  mustSend(ctx: object, key: string): boolean {
    const m = this.of(ctx), t = this.now();
    if (t - (m.get(key) ?? -Infinity) < 60) return false;
    m.set(key, t);
    return true;
  }
}

/** The one of the app. */
export const tableBank = new TableBank();
