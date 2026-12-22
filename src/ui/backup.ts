// Backups of all that this browser keeps for the app: what is in localStorage, and the samples and attached files in IndexedDB. The form of
// the file is core/backup.ts; Settings shows the buttons (backupRow.tsx). The API key is kept nowhere, so no backup has it.
import { KeptValues } from '../audio/keptValues';
import { KEY_PREFIX, type BackupContents, type KeptEntries } from '../core/backup';

/** The open song, which is ahead of what is stored: what to store for it now, and whether it may go on being stored. */
export interface OpenSong { stored(): Record<string, string>; hold(on: boolean): void }

/** Collects what is kept for a backup, and puts one back (Facade over the stores). */
export class Backups {
  #song: OpenSong | null = null;

  /** local: where the texts are; kept: the databases, by the name a backup gives them. */
  constructor(private readonly local: () => Storage, private readonly kept: Record<string, Pick<KeptValues, 'all' | 'put'>>) {}

  /** Tells whose song is open. */
  watch(song: OpenSong) { this.#song = song; }

  /** Everything kept now. missed: the names of databases that could not be read. */
  async collect(made: Date): Promise<BackupContents & { missed: string[] }> {
    const local = { ...this.#texts(), ...this.#song?.stored() }, kept: Record<string, KeptEntries> = {}, missed: string[] = [];
    for (const [name, store] of Object.entries(this.kept)) {
      try { kept[name] = await store.all(); } catch { missed.push(name); }
    }
    return { made, local, kept, missed };
  }

  /**
   * Puts a backup in place of what is kept. Samples and attached files are added, and none is deleted. The app must be loaded again
   * after it, as it still has the old song open, which is no longer stored from here on. Rejects, with everything as it was in localStorage, if there is no room.
   */
  async restore({ local, kept }: BackupContents): Promise<void> {
    // First what may fail for want of room and replaces nothing
    try {
      for (const [name, store] of Object.entries(this.kept)) for (const [key, value] of kept[name] ?? []) await store.put(key, value);
    } catch { throw new Error('This browser has no room for the samples in the backup, or does not let the app keep them. Your songs and instruments here are as they were.'); }
    const before = this.#texts();
    this.#song?.hold(true);
    try { this.#replace(local); } catch {
      this.#replace(before);
      this.#song?.hold(false);
      throw new Error('This browser has no room for the backup, so nothing was replaced.');
    }
  }

  #keys() {
    const l = this.local();
    return Array.from({ length: l.length }, (_, i) => l.key(i)!).filter(k => k.startsWith(KEY_PREFIX));
  }
  #texts() { return Object.fromEntries(this.#keys().map(k => [k, this.local().getItem(k)!])); }
  #replace(texts: Record<string, string>) {
    const l = this.local();
    this.#keys().forEach(k => l.removeItem(k));
    for (const [k, v] of Object.entries(texts)) l.setItem(k, v);
  }
}

/** The app's backups. */
export const backups = new Backups(() => localStorage, { samples: new KeptValues('modsynth', 'samples'), attached: new KeptValues('modsynth-attached', 'files') });
