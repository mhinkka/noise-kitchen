// Share links: a whole patch packed into the address after "#", so opening the link opens the patch.
// The patch is written without knob values that equal their defaults, compressed, and base64url-encoded:
// a typical instrument makes a link of one or two thousand characters. Nothing is sent to a server,
// as browsers keep the part after "#" to themselves.
import { defOf } from './subpatch';
import { sanitize } from './patch';
import type { Patch } from './types';

/** Starts the address part holding a patch. The letter after "p" says how it is packed: z compressed, j plain. */
const PREFIX = '#p';

/** A shared patch: the patch and its name. */
export interface Shared { name: string; patch: Patch }

/** The patch without default knob values, which loading fills in again (see sanitize). */
function compact(p: Patch): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      const defs = defOf(m).params;
      const params = Object.fromEntries(Object.entries(m.params).filter(([k, v]) => defs.find(d => d.id === k)?.def !== v));
      return { ...m, params };
    }),
    cables: p.cables,
  };
}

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

/** The address that opens this patch, under the given name: this page's address with the patch after "#". */
export async function shareUrl(patch: Patch, name: string, base = location.href.split('#')[0]) {
  const json = new TextEncoder().encode(JSON.stringify({ n: name, p: compact(patch) }));
  const packed = canCompress() ? 'z' + toB64(await pipe(json, new CompressionStream('deflate-raw'))) : 'j' + toB64(json);
  return `${base}${PREFIX}${packed}`;
}

/** Whether an address part ("#…") holds a shared patch. */
export const isShareHash = (hash: string) => hash.startsWith(PREFIX + 'z') || hash.startsWith(PREFIX + 'j');

/** The patch in an address part made by shareUrl, checked like a loaded file, or null if it is damaged. */
export async function readShareHash(hash: string): Promise<Shared | null> {
  if (!isShareHash(hash)) return null;
  try {
    const kind = hash[PREFIX.length], bytes = fromB64(hash.slice(PREFIX.length + 1));
    const json = kind === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    const x = JSON.parse(new TextDecoder().decode(json));
    const patch = sanitize(x?.p);
    if (!patch || !patch.modules.length) return null;
    const name = typeof x.n === 'string' && x.n.trim() ? x.n.trim().slice(0, 60) : 'Shared instrument';
    return { name, patch };
  } catch { return null; }
}
