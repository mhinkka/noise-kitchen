// What a MIDI file says about itself in words, such as its title, copyright and the notes of whoever made it, as the
// description of the song made of it.
import { MAX_DESC } from './instrumentInfo';
import type { MidiFile, MidiText } from './midiFile';

/** The major and minor keys by how many sharps they have, from seven flats up. */
const MAJOR = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const MINOR = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
/** The name of a key, from its sharps (or flats, below 0). */
const keyName = ({ sharps, minor }: { sharps: number; minor: boolean }) => `${(minor ? MINOR : MAJOR)[sharps + 7]} ${minor ? 'minor' : 'major'}`;

/** Text from a file as Markdown that shows it as it is. Web addresses stay whole. */
export const plain = (text: string) => text.replace(/\s+/g, ' ').split(' ').map(w => (/^https?:\/\//i.test(w) ? w : w.replace(/[\\`*_[\]<>#|~]/g, '\\$&')))
  .join(' ').replace(/^([-+])(?=\s)/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');

/** Different texts, the first of each. Capitals make no difference. */
function distinct(texts: readonly (string | undefined)[], but: readonly (string | undefined)[] = []): string[] {
  const seen = new Set(but.map(t => t?.toLowerCase()));
  return texts.filter((t): t is string => {
    if (!t || seen.has(t.toLowerCase())) return false;
    seen.add(t.toLowerCase());
    return true;
  });
}

/**
 * What a karaoke file says in a text: they mark a title with @T and remarks with @I, start a line of the lyrics with a slash,
 * and have other marks for programs only. Any other text is as it is.
 */
function karaoke(text: string): { title?: string; note?: string } {
  if (/^[\\/]/.test(text)) return {};
  const mark = /^@([A-Z])/.exec(text)?.[1], rest = text.slice(2).trim();
  return !mark ? { note: text } : mark === 'T' ? { title: rest } : mark === 'I' ? { note: rest } : {};
}

/**
 * A file's words as Markdown, or undefined if it has none. shown: names that are seen elsewhere already, as those of the song's tracks.
 * Lyrics are left out: a file has them syllable by syllable.
 */
export function aboutMidi(file: MidiFile, shown: readonly string[]): string | undefined {
  const [head] = file.tracks, texts = file.tracks.flatMap(t => t.texts ?? []);
  const first = file.tracks.reduce((m, t) => Math.min(m, t.events.find(e => e.kind === 'on')?.tick ?? Infinity), Infinity);
  const of = (kind: MidiText['kind']) => texts.filter(t => t.kind === kind).map(t => t.text);
  // Text further on is most often lyrics
  const said = texts.filter(t => t.kind === 'text' && (!t.tick || t.tick < first)).map(t => karaoke(t.text));

  // The first track's name is the title of the whole, unless it is one of several that play
  const named = file.tracks.length === 1 || !head?.events.some(e => e.kind === 'on') ? head?.name : undefined;
  const titles = distinct([named, ...said.map(s => s.title)]), copyright = distinct(of('copyright')), notes = distinct(said.map(s => s.note), [...titles, ...copyright]);
  const names = distinct([...file.tracks.flatMap(t => [t.name, ...(t.texts ?? []).filter(x => x.kind === 'instrument').map(x => x.text)])], [...titles, ...copyright, ...notes, ...shown]);
  const markers = distinct(of('marker'));
  const line = (label: string, values: readonly string[]) => (values.length ? [`**${label}:** ${values.map(plain).join(', ')}`] : []);
  const list = (label: string, values: readonly string[]) => (values.length ? [`**${label}:**\n${values.map(v => `- ${plain(v)}`).join('\n')}`] : []);
  const all = [
    ...line('Title', titles), ...line('Copyright', copyright), ...(file.key ? line('Key', [keyName(file.key)]) : []),
    ...list('Notes', notes), ...list('Track texts', names), ...line('Markers', markers),
  ].join('\n\n');
  return fitDesc(all);
}

/** A description no longer than a song keeps, cut between words so that no mark is cut in two; undefined for none. */
export function fitDesc(all: string): string | undefined {
  if (all.length <= MAX_DESC) return all || undefined;
  const cut = all.slice(0, MAX_DESC - 2);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n')))} …`;
}
