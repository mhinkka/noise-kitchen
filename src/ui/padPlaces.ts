// The pads the user has taught the app, for each device by the name of its port. They are about the hardware and not the song, so they are kept in this
// browser. An Observer store: the MIDI ports make their devices anew when it changes.
import { tidyTaught, type TaughtPad } from '../core/midiDevices/taughtPads';

const KEY = 'modsynth.padPlaces.v1';

export class PadPlaces {
  private readonly places: Map<string, readonly TaughtPad[]>;
  private readonly watchers = new Set<() => void>();

  constructor(private readonly storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) { this.places = this.read(); }

  /** The pads of a device from the first on, the same list until it is taught again; undefined if it was not. */
  of(port: string): readonly TaughtPad[] | undefined { return this.places.get(port); }

  /** Keeps the pads of a device, or forgets them without any. */
  teach(port: string, pads?: readonly TaughtPad[]) {
    if (pads?.length) this.places.set(port, pads); else this.places.delete(port);
    try { this.storage().setItem(KEY, JSON.stringify(Object.fromEntries(this.places))); } catch { /* storage unavailable: they hold for this visit */ }
    this.watchers.forEach(cb => cb());
  }

  /** Calls cb when any change. Returns a function that stops it. */
  subscribe(cb: () => void) {
    this.watchers.add(cb);
    return () => { this.watchers.delete(cb); };
  }

  private read() {
    try {
      const x: unknown = JSON.parse(this.storage().getItem(KEY) ?? '{}');
      return new Map(Object.entries(x && typeof x === 'object' ? x : {}).flatMap(([port, pads]) => { const t = tidyTaught(pads); return t ? [[port, t] as const] : []; }));
    } catch { return new Map<string, readonly TaughtPad[]>(); }
  }
}

/** Those of this browser. */
export const padPlaces = new PadPlaces();
