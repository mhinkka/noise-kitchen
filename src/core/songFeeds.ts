// What the modules of an instrument get from its track and the song without a cable: the track's notes, the song's tempo, its chords or key, and the
// sound of other tracks. The rack marks these modules, and the jacks concerned (ui/songFeed.tsx), as nothing else there shows where that comes from.
import { enginePatch } from './bypass';
import { membersOf } from './groups';
import { RETURN, sendsOf } from './sends';
import { followsSong, trackName, type Song, type Track } from './song';
import { hasAudio } from './audioClips';
import { takesRecordings } from './recordingRoute';
import { allClips } from './slots';
import { noteTargets, runsOnNotes, waitsForNotes } from './songPlayback';
import { defOf } from './subpatch';
import { movedByNotes, TRANSPOSE_JACK } from './transpose';
import type { SubPath } from './subPath';
import type { ModuleState, ModType, Patch } from './types';

/** What a module can get without a cable. */
export type FeedKind = 'notes' | 'tempo' | 'harmony' | 'sound';

/** One thing a module gets without a cable. */
export interface Feed {
  kind: FeedKind;
  /** What it is, in the user's words, as a sentence or two. */
  text: string;
  /** The inputs of the module it comes in place of, or plays along with. */
  jacks: readonly string[];
}

/** The feeds of the modules of one level of an instrument, by the id each has there. */
export type Feeds = ReadonlyMap<string, readonly Feed[]>;

/** What stands between a module and its neighbours while the feeds of one are worked out. */
interface Around { song: Song; track: Track; patched(m: string, jack: string): boolean; plays: ReadonlySet<string> }

/** The inputs of KIT that its track's notes come in place of. */
const KIT_JACKS = ['gate', 'voct', 'vel'];
/** What the Song knob of QUANT takes the notes from. */
const HARMONY = ['', 'The song’s chords choose the notes it lets through, or the song’s key where there is no chord.', 'The song’s key chooses the notes it lets through.'];

/** Names in a row, as "A, B and C". */
const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** The feed of the track's notes. */
function notesOf(m: ModuleState, { track, plays }: Around): Feed[] {
  if (movedByNotes(m) && waitsForNotes(track)) return [{ kind: 'notes', text: 'The notes of the track move its pattern: C4 plays it as written.', jacks: [TRANSPOSE_JACK] }];
  if (!plays.has(m.id)) return [];
  return [{ kind: 'notes', text: `The notes of the track “${trackName(track)}” play it.`, jacks: m.type === 'kit' ? KIT_JACKS : [] }];
}

/** The feed of the song's tempo, for a module that keeps to it unless something else clocks it, or its track does not follow the song. TRACK IN always does. */
function tempoOf(m: ModuleState, { track, patched }: Around): Feed[] {
  const { inTime } = defOf(m);
  if (!inTime || (m.type !== 'trackin' && !followsSong(track)) || (inTime.unless && patched(m.id, inTime.unless))) return [];
  const timed = m.type === 'trackin' ? 'The song’s tempo and place set its Clock, Reset and Run.' : 'While the song plays, it keeps to the song’s tempo and place, not to its own Tempo.';
  const byNotes = followsSong(track) && waitsForNotes(track) && runsOnNotes(track.instrument);
  return [{ kind: 'tempo', text: byNotes ? `${timed} It steps only while a note on the track lasts.` : timed, jacks: inTime.unless ? [inTime.unless] : [] }];
}

/** The feed of the song's chords or key. */
function harmonyFeed(m: ModuleState, flat: Patch): Feed[] {
  const chord = m.type === 'trackin' && flat.cables.some(c => c.from.m === m.id && ['chord', 'root'].includes(c.from.p));
  const text = chord ? 'The song’s chords set its Chord and Root.' : m.type === 'quant' && HARMONY[Math.round(m.params.song ?? 0)];
  return text ? [{ kind: 'harmony', text, jacks: [] }] : [];
}

/** The feed of the sound of other tracks. */
function soundOf(m: ModuleState, { song, track }: Around): Feed[] {
  if (m.type !== RETURN) return [];
  const from = listed((track.isGroup ? membersOf(song, track.id) : song.tracks.filter(t => sendsOf(song, t).some(x => x.to === track.id))).map(t => `“${trackName(t)}”`));
  const text = track.isGroup ? (from ? `The sound of the tracks in this group: ${from}.` : 'The sound of the tracks in this group. There are none yet.')
    : from ? `What these tracks send here: ${from}.` : 'What other tracks send here. None does yet.';
  return [{ kind: 'sound', text, jacks: [] }];
}

/** The feed of the recordings on the track. flat: its instrument as the engine plays it. */
const recordingsOf = (m: ModuleState, track: Track, flat: Patch): Feed[] =>
  (takesRecordings(flat, m) && hasAudio(allClips(track)) ? [{ kind: 'sound', text: 'The recordings on this track play into it.', jacks: [] }] : []);

/** The feeds of a sub-patch: those of the modules inside it, each kind once, naming who gets it. */
function together(inside: readonly { type: ModType; name: string; feeds: readonly Feed[] }[]): Feed[] {
  const kinds = [...new Set(inside.flatMap(x => x.feeds.map(f => f.kind)))];
  return kinds.map(kind => {
    const those = inside.filter(x => x.feeds.some(f => f.kind === kind)), names = listed([...new Set(those.map(x => x.name))]);
    return { kind, text: `For ${names} inside it: ${those[0].feeds.find(f => f.kind === kind)!.text}`, jacks: [] };
  });
}

/**
 * What the modules at one level of a track's instrument get without a cable. here: the path to that level. A sub-patch gets what the modules
 * inside it do. Bypassed modules, which play nothing, get nothing.
 */
export function songFeeds(song: Song, track: Track, here: SubPath): Feeds {
  const flat = enginePatch(track.instrument), into = new Set(flat.cables.map(c => `${c.to.m}:${c.to.p}`));
  const around: Around = { song, track, patched: (m, jack) => into.has(`${m}:${jack}`), plays: new Set(noteTargets(flat)) };
  const fed = flat.modules.filter(m => !m.bypass).map(m => ({ id: m.id, type: m.type, name: defOf(m).name, feeds: [...notesOf(m, around), ...tempoOf(m, around), ...harmonyFeed(m, flat), ...soundOf(m, around), ...recordingsOf(m, track, flat)] })).filter(x => x.feeds.length);
  const shown: Patch | null = here.in(track.instrument), out = new Map<string, readonly Feed[]>();
  for (const { id } of shown?.modules ?? []) {
    const at = here.prefix + id, own = fed.find(x => x.id === at);
    const feeds = own ? own.feeds : together(fed.filter(x => x.id.startsWith(at + '/')));
    if (feeds.length) out.set(id, feeds);
  }
  return out;
}
