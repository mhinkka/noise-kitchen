// The files attached to the conversation with the assistant, kept in IndexedDB beside it, so that read_file can read them again after a
// reload. The conversation holds their names; a file no longer named there is forgotten, and Clear forgets all. See decision 74.
import { KeptValues } from '../../audio/keptValues';
import { checkAttached, type Attached } from '../../core/ai/attachments';

/** Where the files are kept. */
export type FileKeeper = Pick<KeptValues, 'all' | 'put' | 'forget' | 'clear'>;

/** The files in memory, written through to where they are kept. A browser that keeps nothing has them until a reload. */
export class AttachmentStore {
  readonly #files = new Map<string, Attached>();
  #loading: Promise<void> | null = null;

  constructor(private readonly keeper: FileKeeper) {}

  /** Resolves once what was kept before is there; it is read when first asked for. */
  ready(): Promise<void> {
    return (this.#loading ??= this.keeper.all().then(kept => {
      for (const [name, raw] of kept) { const f = checkAttached(raw); if (f && !this.#files.has(name)) this.#files.set(name, f); }
    }, () => undefined));
  }

  /** The names of all files. */
  get names(): string[] { return [...this.#files.keys()]; }

  /** All files. */
  get files(): Attached[] { return [...this.#files.values()]; }

  /** A file by its name, case ignored. */
  get(name: string): Attached | undefined {
    const same = (n: string) => n.trim().toLowerCase();
    return this.#files.get(name) ?? [...this.#files.values()].find(f => same(f.name) === same(name));
  }

  /** Keeps files that have become part of the conversation. */
  add(files: readonly Attached[]) {
    for (const f of files) { this.#files.set(f.name, f); this.keeper.put(f.name, f).catch(() => undefined); }
  }

  /** Forgets all files but those named. */
  async keepOnly(names: ReadonlySet<string>) {
    await this.ready();
    const gone = this.names.filter(n => !names.has(n));
    gone.forEach(n => this.#files.delete(n));
    if (gone.length) await this.keeper.forget(gone).catch(() => undefined);
  }

  /** Forgets every file. */
  clear() {
    this.#files.clear();
    this.#loading = Promise.resolve();
    this.keeper.clear().catch(() => undefined);
  }
}

/** The app's one store of attached files. */
export const attachments = new AttachmentStore(new KeptValues('modsynth-attached', 'files'));
