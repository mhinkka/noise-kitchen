// Links that open a MIDI file from elsewhere on the web and play it: the app's address with ?midi= and the file's address, such as
// https://example.org/noise-kitchen/?midi=https://example.org/songs/tune.mid. Pure rules: which addresses are taken, and the song's name.
// ui/midiLink.ts fetches the file and opens it. See decision 43 for what keeps such a link safe.
import { nameOfFile } from './midiImport';

/** The name of the parameter in the app's address that holds the file's. */
export const MIDI_PARAM = 'midi';

/** The longest file address taken, in characters. */
const MAX_URL = 2000;

/** The MIDI file a link names: where it is fetched from, and whether that is the secure (https) form of a plain http address. */
export interface MidiLink { url: URL; upgraded: boolean }

/**
 * The MIDI file a link names, or why it is not taken, or null when the link names none. search: the page's query string;
 * page: the page's own address, against which a relative one is read.
 * Only web addresses (http and https) are taken, with no user name or password in them: nothing else can be reached, such as files on the
 * computer or data the link carries itself. A secure page cannot read plain http (browsers block it as mixed content), so there a
 * plain http address is fetched in its https form, which most sites also serve.
 */
export function midiLinkOf(search: string, page: string): MidiLink | { error: string } | null {
  const raw = new URLSearchParams(search).get(MIDI_PARAM);
  if (raw === null) return null;
  const text = raw.trim();
  if (!text) return { error: 'The link names no MIDI file.' };
  if (text.length > MAX_URL) return { error: 'The address of the MIDI file in the link is too long.' };
  let url: URL, own: URL;
  try { url = new URL(text, page); own = new URL(page); } catch { return { error: 'The address of the MIDI file in the link is not a web address.' }; }
  if (url.username || url.password) return { error: 'The address of the MIDI file may not hold a user name or password.' };
  // Named protocols only: blob: and the like share the page's origin, so an origin check would let them through
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: 'The address of the MIDI file must start with http or https.' };
  const upgraded = url.protocol === 'http:' && own.protocol === 'https:';
  if (upgraded) url.protocol = 'https:';
  return { url, upgraded };
}

/** A song's name from the address of its file: the file's name without its ending, or else the site's. */
export function nameOfMidiUrl(url: URL): string {
  const last = url.pathname.split('/').filter(Boolean).pop() ?? '';
  let name = last;
  try { name = decodeURIComponent(last); } catch { /* keep it as written */ }
  return nameOfFile(name) || url.hostname || 'MIDI file';
}

/** The page's address without the link's MIDI file, so that a reload does not open it again over later changes. */
export function withoutMidiLink(page: string): string {
  const url = new URL(page);
  url.searchParams.delete(MIDI_PARAM);
  return url.pathname + url.search + url.hash;
}

/** A link that opens a MIDI file in the app at `app`, for sharing. */
export function midiLink(app: string, file: string): string {
  const url = new URL(app);
  url.searchParams.set(MIDI_PARAM, file);
  return url.toString();
}
