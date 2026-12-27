// What is copied as text, to be pasted into any tab or browser: a song or an instrument, exactly as its file, or modules, a track or clips in the same manner.
// Here it is written and read back with every check that a file gets, as text on the clipboard may come from anywhere. Share links are read too.
// Pure rules; ui/appClipboard.ts puts it there. See decisions 154 and 155.
import { sanitizeClip, type Clip as CopiedModules } from './clipboard';
import { INSTRUMENT_FILE, instrumentFields, instrumentIn, isInstrumentFile, isNewer, SONG_FILE, songFields, songIn, type FileKind, type NamedInstrument } from './fileText';
import { MODULE_LIBRARY_FORMAT } from './moduleLibraryFile';
import { readShareHash, readSongHash } from './shareLink';
import { songFromPatch, type Clip, type Song, type Track } from './song';
import { LIBRARY_FORMAT } from './subLibraryFile';
import { sampleIds } from './subpatch';
import { clipSamples } from './takeChoices';
import { allClips } from './slots';
import { sanitizeCopied, type Copied } from './trackCopy';
import type { Patch } from './types';

/** Something that was copied. */
export type Thing = Copied | { kind: 'modules'; clip: CopiedModules } | { kind: 'song'; song: Song } | { kind: 'instrument' } & NamedInstrument;
/** Something copied, of one kind or some. */
export type ThingOf<K extends Thing['kind']> = Extract<Thing, { kind: K }>;
/** Something copied, as read from text. copy: the id of that very copy; samples: those embedded, as in a file, still to be checked. */
export interface Pasted { thing: Thing; copy?: string; samples?: unknown }

// "noise-kitchen-modules" is a library of modules (core/moduleLibraryFile.ts)
const KINDS: Record<Thing['kind'], FileKind> = {
  modules: { format: 'noise-kitchen-copied-modules', version: 1 }, track: { format: 'noise-kitchen-track', version: 1 }, clips: { format: 'noise-kitchen-clips', version: 1 },
  instrument: INSTRUMENT_FILE, song: SONG_FILE,
};
/** The longest text that is read. */
export const MAX_READ = 100e6;
/** The longest text that is searched for a link; the links of songs are far shorter. */
const MAX_LINK_TEXT = 2e6;
/** Said when the clipboard holds something else. */
export const NOTHING = 'There is nothing here that can be pasted. Copy a song, an instrument, a module, a track or a clip first.';
const DAMAGED = 'What was copied is damaged or cut short. Copy it again.';

/** Something copied, checked after it was read back; null if it is unusable. */
export function sanitizeThing(x: unknown): Thing | null {
  const m = x as ({ kind?: unknown; clip?: unknown } & Record<string, unknown>) | null;
  if (m?.kind === 'modules') { const clip = sanitizeClip(m.clip); return clip && { kind: 'modules', clip }; }
  if (m?.kind === 'song') { const song = songIn(m); return song && { kind: 'song', song }; }
  if (m?.kind === 'instrument') { const found = instrumentIn({ ...m, format: INSTRUMENT_FILE.format }); return found && { kind: 'instrument', ...found }; }
  return sanitizeCopied(x);
}

/** The text of a copy. */
export const textOfCopy = (thing: Thing, copy: string, samples?: object) => JSON.stringify({
  ...(thing.kind === 'song' ? songFields(thing.song) : thing.kind === 'instrument' ? instrumentFields(thing) : { ...KINDS[thing.kind], copied: thing }),
  copy, ...(samples ? { samples } : {}),
});

/** What a text holds, or why it cannot be pasted. */
export function readPasted(text: string): Pasted | { error: string } {
  if (text.length > MAX_READ) return { error: 'That is too large to paste.' };
  let x: Record<string, unknown> | null = null;
  // Most texts are no JSON, which is quickly seen
  if (/^\s*\{/.test(text)) try { x = JSON.parse(text); } catch { return { error: /^\s*\{\s*"format":\s*"(noise-kitchen|modsynth)-/.test(text) ? DAMAGED : NOTHING }; }
  if (!x) return { error: NOTHING };
  if (x.format === LIBRARY_FORMAT || x.format === MODULE_LIBRARY_FORMAT) return { error: 'That is a library. Install it with Libraries… in the Add module panel.' };
  const kind = isInstrumentFile(x) ? 'instrument' : (Object.keys(KINDS) as Thing['kind'][]).find(k => KINDS[k].format === x.format);
  if (!kind) return { error: NOTHING };
  if (isNewer(x, KINDS[kind])) return { error: 'That was made by a newer version of Noise Kitchen. Reload the app to update it.' };
  const found = kind === 'instrument' ? instrumentIn(x) : null;
  const thing = kind === 'instrument' ? found && { kind, ...found } : sanitizeThing(kind === 'song' ? { kind, song: x.song } : x.copied);
  if (thing?.kind !== kind) return { error: DAMAGED };
  return { thing, ...(typeof x.copy === 'string' ? { copy: x.copy } : {}), ...(x.samples ? { samples: x.samples } : {}) };
}

/** The same for any text: also one with a share link in it, as from a message. Anything a link says is read here; nothing is fetched. */
export async function readPastedText(text: string): Promise<Pasted | { error: string }> {
  const link = text.length <= MAX_LINK_TEXT && !/^\s*\{/.test(text) ? /https?:\/\/[^\s#]+(#[ps][zj][\w-]+)/.exec(text)?.[1] : undefined;
  if (!link) return readPasted(text);
  const song = await readSongHash(link), shared = song ? null : await readShareHash(link);
  return song ? { thing: { kind: 'song', song } } : shared ? { thing: { kind: 'instrument', ...shared } } : { error: 'That share link is damaged: it may have been cut short when it was copied.' };
}

/** The samples that something copied plays, the app's own included. */
export function samplesOfThing(c: Thing): string[] {
  if (c.kind === 'modules') return sampleIds({ modules: c.clip.modules, cables: [] });
  if (c.kind === 'instrument') return sampleIds(c.patch);
  const tracks = c.kind === 'clips' ? [] : tracksOf(c), clips = c.kind === 'clips' ? c.rows.flat() : tracks.flatMap(allClips);
  return [...new Set([...tracks.flatMap(t => sampleIds(t.instrument)), ...clips.flatMap(clipSamples)])];
}
const tracksOf = (c: Extract<Thing, { kind: 'track' | 'song' }>) => (c.kind === 'song' ? c.song.tracks : [c.track, ...(c.members ?? [])]);

/** Something copied as what the assistant can read: a song, or an instrument. Tracks and clips become a song of their own, at a tempo that says nothing. */
export function readable(c: Thing): { kind: 'song'; song: Song } | { kind: 'instrument'; patch: Patch } {
  if (c.kind === 'song') return c;
  if (c.kind === 'instrument') return { kind: 'instrument', patch: c.patch.name ? c.patch : { ...c.patch, name: c.name } };
  if (c.kind === 'modules') return { kind: 'instrument', patch: { modules: c.clip.modules, cables: c.clip.cables, name: 'Copied modules' } };
  const empty: Patch = { modules: [], cables: [] }, base = songFromPatch(empty);
  if (c.kind === 'track') return { kind: 'song', song: { ...base, name: 'Copied track', tracks: tracksOf(c) } };
  const tracks = c.rows.map((clips, i): Track => ({ ...base.tracks[0], id: `row${i + 1}`, instrument: { ...empty, name: 'Unknown' }, clips }));
  return { kind: 'song', song: { ...base, name: 'Copied clips', tracks } };
}

/** A copied song, track or clips after a change that is made for whole songs, as cutting recordings to what is played. s: the song they are from, for its tempo. */
export function throughSong(c: Copied | { kind: 'song'; song: Song }, s: Song, fn: (s: Song) => Song): Thing {
  if (c.kind === 'song') return { ...c, song: fn(c.song) };
  if (c.kind === 'track') {
    const [track, ...members] = fn({ ...s, tracks: tracksOf(c) }).tracks;
    return { ...c, track, ...(c.members ? { members } : {}) };
  }
  const row = (clips: Clip[], i: number): Track => ({ id: `row${i}`, color: '', instrument: { modules: [], cables: [] }, clips, vol: 1, pan: 0 });
  return { ...c, rows: fn({ ...s, tracks: c.rows.map(row) }).tracks.map(t => t.clips) };
}
