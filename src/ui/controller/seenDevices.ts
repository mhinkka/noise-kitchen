// Which MIDI devices the app has offered its help with, so that it does so once for each.

/** Where they are remembered: localStorage in the app. */
export type SeenStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'modsynth.devices.v1';

/** The devices seen in this browser, by name. */
export class SeenDevices {
  private readonly names: Set<string>;

  constructor(private readonly storage: () => SeenStorage = () => localStorage) { this.names = new Set(this.read()); }

  /** Whether any was. */
  get any() { return this.names.size > 0; }

  has(name: string) { return this.names.has(name); }

  add(name: string) {
    if (this.names.has(name)) return;
    this.names.add(name);
    try { this.storage().setItem(KEY, JSON.stringify([...this.names])); } catch { /* storage unavailable: it is offered at every visit */ }
  }

  private read(): string[] {
    try {
      const x: unknown = JSON.parse(this.storage().getItem(KEY) ?? '[]');
      return Array.isArray(x) ? x.filter((n): n is string => typeof n === 'string') : [];
    } catch { return []; }
  }
}
