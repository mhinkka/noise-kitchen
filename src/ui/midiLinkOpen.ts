// Opening the MIDI file a link names (?midi=…) at start-up: fetching it with limits, and handing over the song it makes.
// The rules of which addresses are taken are in core/midiLink.ts; decision 43 says why it is safe.
import { useEffect } from 'react';
import { MAX_MIDI_BYTES } from '../core/midiFile';
import { midiSongOfBytes, type MidiSong } from '../core/midiImport';
import { midiLinkOf, nameOfMidiUrl, withoutMidiLink, type MidiLink } from '../core/midiLink';
import { useLatest } from './hooks';

/** How long fetching a file may take, in milliseconds. */
const FETCH_MS = 20_000;

/** What a link gave: a file's song and its name, or why there is none. */
export type MidiLinkResult = { file: MidiSong; name: string } | { error: string };

/** Reads at most MAX_MIDI_BYTES of a response, so that a huge or endless one is refused without being kept whole. */
async function boundedBytes(res: Response): Promise<Uint8Array | null> {
  const reader = res.body?.getReader();
  if (!reader) { const all = new Uint8Array(await res.arrayBuffer()); return all.length > MAX_MIDI_BYTES ? null : all; }
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_MIDI_BYTES) { void reader.cancel(); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
  return all;
}

/**
 * Fetches a MIDI file and reads its song. Nothing of the person is sent: no cookies or other credentials, and no address of the page
 * it came from. The bytes are only ever read as a MIDI file, never run or shown as a page.
 */
export async function fetchMidiSong({ url, upgraded }: MidiLink, fetcher: typeof fetch = fetch): Promise<MidiLinkResult> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), FETCH_MS);
  try {
    const res = await fetcher(url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: stop.signal });
    if (!res.ok) return { error: `The MIDI file could not be fetched (the site answered ${res.status}).` };
    const bytes = await boundedBytes(res);
    if (!bytes) return { error: 'The MIDI file is larger than 5 MB.' };
    const file = midiSongOfBytes(bytes);
    return 'error' in file ? file : { file, name: nameOfMidiUrl(url) };
  } catch {
    return { error: stop.signal.aborted ? 'Fetching the MIDI file took too long.'
      : `The MIDI file could not be fetched. The site may not let other sites read its files (it must allow CORS), or it is offline.${upgraded
        ? ' The link names a plain http address, which this secure page may only read in its https form, and the site may not offer that.' : ''}` };
  } finally { clearTimeout(timer); }
}

/** The link's file once taken out of the address: what it named, and its song as it comes. Taken once, whatever runs it again. */
let taken: { name?: string; result: Promise<MidiLinkResult> } | null | undefined;

/** Takes the MIDI file out of the page's address (so that a reload does not open it again over later changes) and starts fetching it. */
function takeMidiLink() {
  if (taken !== undefined) return taken;
  const url = midiLinkOf(location.search, location.href);
  if (url) window.history.replaceState(null, '', withoutMidiLink(location.href));
  taken = !url ? null : 'error' in url ? { result: Promise.resolve(url) } : { name: nameOfMidiUrl(url.url), result: fetchMidiSong(url) };
  return taken;
}

/** Whether the page was opened with a link to a MIDI file. To be asked before the app first renders. */
export const opensMidiLink = () => midiLinkOf(location.search, location.href) !== null;

/** At start-up: if the page's address names a MIDI file, fetches it and hands over its song or why there is none. onFetching: told its name as fetching starts. */
export function useMidiLink(onFile: (r: MidiLinkResult) => void, onFetching: (name: string) => void) {
  const latest = useLatest({ onFile, onFetching });
  useEffect(() => {
    const link = takeMidiLink();
    if (!link) return;
    if (link.name) latest.current.onFetching(link.name);
    let live = true;
    void link.result.then(r => { if (live) latest.current.onFile(r); });
    return () => { live = false; };
  }, [latest]);
}
