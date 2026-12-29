// A backup: everything the app keeps in a browser, in one file, to be put back there or in another browser. It is a ZIP file with a list
// (backup.json) and the bytes of the samples beside it. What is kept is taken as it is, unread: whatever reads it at start-up is careful
// with old and damaged data already. Pure rules; ui/backup.ts does the reading and the putting back.
import { readZip, ZipWriter } from './zip';

/** What every key of this app in localStorage begins with; a backup neither takes nor touches any other. */
export const KEY_PREFIX = 'modsynth.';
/** What tells a backup from other ZIP files. */
const FORMAT = 'noise-kitchen-backup', VERSION = 1, LIST = 'backup.json';

/** Values by name, as one database keeps them. */
export type KeptEntries = Map<string, unknown>;

/** What a backup holds: the texts of localStorage by key, and the values of each database by its name. */
export interface BackupContents { made: Date; local: Record<string, string>; kept: Record<string, KeptEntries> }

/** One value in the list: its fields, but for those that are bytes, which are files of their own. */
interface Listed { name: string; value: Record<string, unknown>; bytes: Record<string, string> }

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** The backup as a file. Its bytes are not joined, so that many large samples need no second copy in memory. */
export function writeBackup({ made, local, kept }: BackupContents): Blob {
  const zip = new ZipWriter(made), parts: BlobPart[] = [];
  const add = (name: string, data: Uint8Array) => { parts.push(zip.add(name, data) as BlobPart, data as BlobPart); };
  let n = 0;
  const lists = Object.fromEntries(Object.entries(kept).map(([store, entries]) => [store, [...entries].filter(([, v]) => isRecord(v)).map(([name, v]): Listed => {
    const value: Record<string, unknown> = {}, bytes: Record<string, string> = {};
    for (const [field, x] of Object.entries(v as Record<string, unknown>)) {
      if (!(x instanceof ArrayBuffer)) { value[field] = x; continue; }
      bytes[field] = `${store}/${++n}`;
      add(bytes[field], new Uint8Array(x));
    }
    return { name, value, bytes };
  })]));
  add(LIST, new TextEncoder().encode(JSON.stringify({ format: FORMAT, version: VERSION, made: made.toISOString(), local, kept: lists })));
  parts.push(zip.finish() as BlobPart);
  return new Blob(parts, { type: 'application/octet-stream' });
}

/** Reads a backup file. Throws, in words for the user, if it is none or is damaged. */
export async function readBackup(file: Blob): Promise<BackupContents> {
  const none = new Error('That file is not a backup of Noise Kitchen, or it is damaged.');
  const files = await readZip(file).catch(() => { throw none; }), list = files.get(LIST);
  if (!list) throw none;
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(await list())); } catch { throw none; }
  if (!isRecord(raw) || raw.format !== FORMAT || !isRecord(raw.local)) throw none;
  if (typeof raw.version !== 'number' || raw.version > VERSION) throw new Error('That backup was made by a newer version of the app. Reload the app to get the newest one, then try again.');
  const local = Object.fromEntries(Object.entries(raw.local).filter((e): e is [string, string] => e[0].startsWith(KEY_PREFIX) && typeof e[1] === 'string'));
  const kept: Record<string, KeptEntries> = {};
  for (const [store, entries] of Object.entries(isRecord(raw.kept) ? raw.kept : {})) {
    const all: KeptEntries = kept[store] = new Map();
    for (const e of Array.isArray(entries) ? entries as Partial<Listed>[] : []) {
      if (typeof e?.name !== 'string' || !isRecord(e.value)) continue;
      const value = { ...e.value };
      for (const [field, path] of Object.entries(e.bytes ?? {})) {
        const get = files.get(path);
        if (!get) throw none;
        value[field] = await get().catch(() => { throw none; });
      }
      all.set(e.name, value);
    }
  }
  const made = new Date(String(raw.made));
  return { made: Number.isNaN(+made) ? new Date(0) : made, local, kept };
}

/** How many things a list kept under a key has. */
const countOf = (text: string | undefined) => { try { const x: unknown = JSON.parse(text ?? '[]'); return Array.isArray(x) ? x.length : 0; } catch { return 0; } };

/** What a backup holds, in words: "the open song, 3 saved songs, 12 saved instruments and 5 samples". */
export function backupSummary({ local, kept }: Pick<BackupContents, 'local' | 'kept'>): string {
  const some = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
  const all = [
    local['modsynth.song.v1'] ? 'the open song' : '',
    some(countOf(local['modsynth.songs.v1']), 'saved song'), some(countOf(local['modsynth.library.v1']), 'saved instrument'),
    some(countOf(local['modsynth.subs.v1']), 'saved sub-patch').replace(/patchs$/, 'patches'), some(countOf(local['modsynth.templates.v1']), 'rack template'), some(kept.samples?.size ?? 0, 'sample'), 'your settings',
  ].filter(Boolean);
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0];
}
