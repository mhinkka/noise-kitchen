// Share links: a whole patch, or a whole song, packed into the address after "#", so opening the link opens it.
// A patch is written without knob values that equal their defaults, compressed, and base64url-encoded:
// a typical instrument makes a link of one or two thousand characters. Nothing is sent to a server,
// as browsers keep the part after "#" to themselves.
import { withoutLines } from './automation';
import { compactPatch } from './compactPatch';
import { sanitize } from './patch';
import type { Song } from './song';
import { compactSong, expandSong } from './songShare';
import type { Patch } from './types';

/** Starts the address part holding a patch. The letter after "p" says how it is packed: z compressed, j plain. */
const PREFIX = '#p';
/** The same for a song. */
const SONG_PREFIX = '#s';

/** Links longer than this, in characters, may be cut short by chat and mail programs. */
export const LONG_LINK = 8000;

/** A shared patch: the patch and its name. */
export interface Shared { name: string; patch: Patch }

const toB64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/** Runs bytes through a compression or decompression stream. */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/** An address holding data after its "#": this page's address, the prefix, how the data is packed, and the data. */
async function pack(data: unknown, prefix: string, base: string) {
  const json = new TextEncoder().encode(JSON.stringify(data));
  const packed = canCompress() ? 'z' + toB64(await pipe(json, new CompressionStream('deflate-raw'))) : 'j' + toB64(json);
  return `${base}${prefix}${packed}`;
}

/** The data in an address part made by pack. Throws if it is damaged. */
async function unpack(hash: string, prefix: string): Promise<unknown> {
  const kind = hash[prefix.length], bytes = fromB64(hash.slice(prefix.length + 1));
  const json = kind === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  return JSON.parse(new TextDecoder().decode(json));
}

const holds = (hash: string, prefix: string) => hash.startsWith(prefix + 'z') || hash.startsWith(prefix + 'j');
const thisPage = () => location.href.split('#')[0];

/** The address that opens this patch, under the given name: this page's address with the patch after "#". */
export const shareUrl = (patch: Patch, name: string, base = thisPage()) => pack({ n: name, p: compactPatch(withoutLines(patch)) }, PREFIX, base);

/** The address that opens this song. */
export const songUrl = (song: Song, base = thisPage()) => pack(compactSong(song), SONG_PREFIX, base);

/** Whether an address part ("#…") holds a shared patch. */
export const isShareHash = (hash: string) => holds(hash, PREFIX);
/** Whether an address part ("#…") holds a shared song. */
export const isSongHash = (hash: string) => holds(hash, SONG_PREFIX);

/** The patch in an address part made by shareUrl, checked like a loaded file, or null if it is damaged. */
export async function readShareHash(hash: string): Promise<Shared | null> {
  if (!isShareHash(hash)) return null;
  try {
    const x = await unpack(hash, PREFIX) as { n?: unknown; p?: unknown } | null;
    const patch = sanitize(x?.p);
    if (!patch || !patch.modules.length) return null;
    const name = typeof x?.n === 'string' && x.n.trim() ? x.n.trim().slice(0, 60) : 'Shared instrument';
    return { name, patch };
  } catch { return null; }
}

/** The song in an address part made by songUrl, checked like a loaded file, or null if it is damaged. */
export async function readSongHash(hash: string): Promise<Song | null> {
  if (!isSongHash(hash)) return null;
  try { return expandSong(await unpack(hash, SONG_PREFIX)); } catch { return null; }
}
