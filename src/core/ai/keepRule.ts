// What the assistant may not change while it improves a song, one just opened from a MIDI or tracker file or the one at hand, by how far the user lets it go: at the first two
// levels the notes, the tempo and the length of it stay, and every part is still heard; at every level the instruments the user chose by
// hand and those that play samples of their own stay, and what the file says about itself. Whatever operation was used, the song it makes is compared with the
// one there was, so new operations need no rule of their own. What the user had muted or soloed already may stay so. It also adds to the description that the song was modified. See decisions 69 and 150.
import { lineAt } from '../automation';
import { masterLine, mixLinesOf } from '../mixLines';
import { MAX_DESC } from '../instrumentInfo';
import { groupOf } from '../groups';
import { isEffectTrack } from '../sends';
import { barCount, sanitizeSong, trackName, type Clip, type Note, type Song, type Track } from '../song';
import { heardClip, noteRoute, playsDrums, playsSeveral, trackNotes } from '../songPlayback';
import { allClips } from '../slots';
import { sampleIds } from '../subpatch';
import { ToolInputError } from './toolInput';

/** How far an improvement may go: the sounds and the mix; new parts too; or the notes and the order of the song as well. */
export type ImproveLevel = 'sounds' | 'parts' | 'free';

/** The levels, from the least to the most, with what each means for the user. */
export const IMPROVE_LEVELS: readonly { id: ImproveLevel; label: string; about: string }[] = [
  { id: 'sounds', label: 'Sounds and mix', about: 'New instruments, effects and levels. Every note, the tempo and the length stay as they are.' },
  { id: 'parts', label: 'Also add parts', about: 'New tracks too, such as a pad or drums. The notes there are, the tempo and the length stay as they are.' },
  { id: 'free', label: 'Rearrange freely', about: 'Anything may change: notes, tempo, and the order and length of the song.' },
];

/** The level with this id, or the most careful one. */
export const levelOf = (x: unknown): ImproveLevel => IMPROVE_LEVELS.find(l => l.id === x)?.id ?? 'sounds';

/** Looks at the song an edit would make (Strategy): gives the song to use, or throws a ToolInputError that says why not. */
export type EditRule = (after: Song) => Song;

/** Notes that start within this many beats of each other are struck together. */
const TOGETHER = 0.05;
/** The share of notes struck together from which a part plays chords: below it, they are overlaps of a single line. */
const CHORD_SHARE = 0.05;

/** Whether a part plays chords, rather than a line whose notes overlap a little. */
export function playsChords(notes: readonly Pick<Note, 'start'>[]): boolean {
  const at = notes.map(n => n.start).sort((a, b) => a - b);
  const together = at.filter((t, i) => (i > 0 && t - at[i - 1] < TOGETHER) || (i + 1 < at.length && at[i + 1] - t < TOGETHER)).length;
  return together > 0 && together >= at.length * CHORD_SHARE;
}

/** What a clip plays: its notes as heard and its lanes, or its recording with all that was done to it. */
const clipPlays = (s: Song, c: Clip) => [c.kind, c.start, c.length, c.loop ?? 0, c.lanes ?? {}, heardClip(s, c).notes.map(n => [n.pitch, n.start, n.length, n.vel]), c.audio ?? 0,
  ...(c.audio?.follow ? [s.chords ?? 0, s.key ?? 0, s.keys ?? 0] : [])]; // one that follows the chords sounds different when they change

/** What a track plays, as text to compare: its clips on the timeline, and those in the scenes. */
const playedBy = (s: Song, t: Track) => JSON.stringify([t.clips.map(c => clipPlays(s, c)), Object.entries(t.slots ?? {}).map(([scene, c]) => [scene, clipPlays(s, c)])]);

/** Below this volume nothing is heard, and the share of a part's notes that a line may silence, as fades do. */
const SILENT = 0.02, FADED_SHARE = 0.25;

/** Whether the lines of a track's volume, its group's and the master's leave too much of the track unheard. */
function silenced(s: Song, t: Track): boolean {
  const group = groupOf(s, t), lines = [t, ...(group ? [group] : [])].flatMap(x => mixLinesOf(x)).filter(l => l.param === 'vol').concat([masterLine(s)].flatMap(l => l ?? []));
  if (!lines.length) return false;
  const notes = trackNotes(s, t);
  return notes.filter(n => lines.some(l => lineAt(l.points, l.pd, n.start) < SILENT)).length > notes.length * FADED_SHARE;
}

/** What sets the time of a song, as text to compare. */
const timeOf = (s: Song) => JSON.stringify([s.bpm, s.tempos ?? [], s.beatsPerBar, s.meters ?? [], s.swing ?? 0]);

/** What stops a whole group from being heard. */
const shut = (g: Track | undefined) => !!g && (!!g.mute || !!g.off || g.vol < SILENT);

/** The line for the description of a song the assistant worked on. It says modified, as whether that is better is for the listener. wish: the user's words on it, shown as they are, not as Markdown. */
export const modifiedLine = (wish: string) =>
  `*Modified with the assistant${wish ? `, after “${wish.replace(/[\\`*_[\]<>#|~]/g, '\\$&')}”` : ''}.*`;

/** The song as it was opened, and what of it an improvement must keep. */
export class KeepRule {
  private readonly original: Song;
  private readonly time: string;
  private readonly played: ReadonlyMap<string, string>;
  private readonly desc: string;

  /** level: how far it may go; kept: the ids of the tracks whose instruments the user chose, or that play samples of the file; wish: the user's words on the music. */
  constructor(opened: Song, private readonly level: ImproveLevel, private readonly kept: readonly string[], wish: string) {
    // Every song an edit makes has been through the gate, so the one it is compared with goes through it too
    this.original = sanitizeSong(opened) ?? opened;
    this.time = timeOf(this.original);
    this.played = new Map(this.original.tracks.map(t => [t.id, playedBy(this.original, t)]));
    const was = this.original.desc?.trim() ?? '', line = modifiedLine(wish), desc = was.endsWith(line) ? was : was ? `${was}\n\n${line}` : line;
    this.desc = desc.length <= MAX_DESC ? desc : was; // what the file says of itself matters more
  }

  /** What should have stayed and did not, in words for the assistant; undefined if all did. */
  whatWasLost(after: Song): string | undefined {
    if ((after.name ?? '') !== (this.original.name ?? '')) return 'The song’s name is the user’s: leave it as it is.';
    if (![this.original.desc ?? '', this.desc].includes(after.desc ?? '')) return 'The song’s description is not yours to change now: leave it as it is. The app adds that the song was modified.';
    if ((after.vol ?? 1) < Math.min(0.05, this.original.vol ?? 1)) return 'The master volume must stay above 5%.';
    const free = this.level === 'free';
    if (!free && timeOf(after) !== this.time) return 'The tempo, its changes, the bar length and the swing of the song must stay as they are.';
    if (!free && JSON.stringify(after.scenes ?? []) !== JSON.stringify(this.original.scenes ?? [])) return 'The scenes of clips to launch must stay as they are.';
    if (!free && JSON.stringify([after.lyrics ?? [], after.lyricSets ?? []]) !== JSON.stringify([this.original.lyrics ?? [], this.original.lyricSets ?? []])) return 'The lyrics of the song must stay as they are.';
    if (free && !after.tracks.some(t => trackNotes(after, t).length || allClips(t).some(c => c.audio))) return 'The song would have nothing left to play.';
    for (const t of this.original.tracks) {
      const now = after.tracks.find(x => x.id === t.id), name = `“${trackName(t)}”`;
      if (!now) { if (free) continue; return `The track ${name} must stay: every part of the song is kept.`; }
      const lost = (free ? undefined : this.lostNotes(t, now, after)) ?? this.lostSound(t, now);
      if (lost) return `${name} (${t.id}): ${lost}`;
    }
    if (free) return undefined;
    if (barCount(after) > barCount(this.original)) return `The song must stay ${barCount(this.original)} bars long: no clip may go on after that.`;
    // Effect tracks do not count: a solo on one silences nobody (trackLevels in core/song.ts)
    const solo = after.tracks.find(t => t.solo && !this.played.has(t.id) && !isEffectTrack(t));
    if (solo) return `“${trackName(solo)}” is soloed, which silences the parts there were: every part must still be heard. Turn its volume up instead.`;
    if (this.level === 'parts') return undefined;
    const added = after.tracks.find(t => !this.played.has(t.id) && (allClips(t).length || !(isEffectTrack(t) || t.isGroup)));
    return added && `“${trackName(added)}” is a new track that is no effect track. Only groups and effect tracks may be added now, whose instrument holds RETURN, and with no clips. Add one of the examples, such as “Shared hall”.`;
  }

  /** The rule for the editor: refuses a song that lost something, and notes in the others that they were modified. */
  readonly rule: EditRule = after => {
    const lost = this.whatWasLost(after);
    if (lost) throw new ToolInputError(`${lost} Nothing was changed by this call.`);
    return after.desc === this.desc ? after : { ...after, desc: this.desc };
  };

  /** What of a track's music is lost. */
  private lostNotes(was: Track, now: Track, after: Song): string | undefined {
    if (playedBy(after, now) !== this.played.get(was.id)) return 'its clips, notes and recordings must stay exactly as they are, and be heard as they are.';
    if ((now.mute && !was.mute) || (now.off && !was.off) || (now.solo && !was.solo) || (now.vol < SILENT && was.vol >= SILENT)) return 'every part must still be heard: do not mute, solo or switch off tracks, or turn one down to nothing.';
    const group = groupOf(after, now);
    if (group && shut(group) && !shut(groupOf(this.original, was))) return `it is in the group “${trackName(group)}”, which is muted, switched off or turned down to nothing: every part must still be heard.`;
    if (silenced(after, now) && !silenced(this.original, was)) return 'the line of its volume, its group’s or the master volume silences more than a quarter of its notes. A fade is fine at the start or the end; every part must still be heard.';
    return undefined;
  }

  /** Why a track's instrument does not suit it: its notes would not sound, or the user chose another. */
  private lostSound(was: Track, now: Track): string | undefined {
    if (playsDrums(was.instrument) !== playsDrums(now.instrument)) {
      return playsDrums(was.instrument) ? 'it plays drums, whose notes name drums: only an instrument that plays them on KIT fits.' : 'its notes are pitches: an instrument that plays drums does not fit.';
    }
    if (noteRoute(was.instrument).names.length && !noteRoute(now.instrument).names.length) return 'nothing in its instrument plays the notes of the track any more. Keep KEYS or a patched TRACK IN, and make a change of several steps in one call.';
    if (playsSeveral(was.instrument) && !playsSeveral(now.instrument) && playsChords(now.clips.flatMap(c => c.notes))) return 'it plays chords, and this instrument plays one note at a time. Choose one that plays several.';
    const samples = this.kept.includes(was.id) ? sampleIds(now.instrument) : [];
    if (this.kept.includes(was.id) && sampleIds(was.instrument).some(id => !samples.includes(id))) return 'it plays its own samples: none of them may be taken out or changed for another.';
    if (this.kept.includes(was.id) && !was.instrument.modules.every(m => now.instrument.modules.some(x => x.id === m.id && x.type === m.type))) {
      return 'the user wants its instrument kept, or it plays samples of its own: keep it, with all its modules. You may turn its knobs and add to it.';
    }
    return undefined;
  }
}
