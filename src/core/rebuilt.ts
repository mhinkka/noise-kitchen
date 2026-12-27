// Rebuilding a recorded song as tracks, from what was heard in it: the song is made to fit the recording (heardSong.ts), and its drums, bass, chords and lead
// are written on tracks of their own, in a group right under the recording. It is a draft: what is not sure is told as such, and left out unless it is asked for. Pure rules. See decision 161.
import type { DrumHit } from './analysis/drumsHeard';
import { formOf, type PartOfForm } from './analysis/formHeard';
import { leadOf } from './analysis/leadHeard';
import type { MusicHeard, WayHeard } from './analysis/musicHeard';
import { bassPart, DRUM_ROWS, drumPart } from './analysis/partsHeard';
import { chordRhythm } from './analysis/rhythmHeard';
import type { WrittenNotes } from './melodyBeats';
import { audioClip, isAudioClip, type AudioTake } from './audioClips';
import { paceOf } from './audioTime';
import { barAt, barNumberAt, beatOfBar } from './bars';
import { writtenOver } from './chordFollow';
import { chordPitches } from './chords';
import { chordSpans, CHORD_VEL } from './chordTrack';
import { groupInstrument } from './groupTrack';
import { inGroup } from './groups';
import { withHeard, type HeardPlace, type HeardWish } from './heardSong';
import { withHeardTrack, withTrackUnder } from './heardTrack';
import { uid } from './patch';
import { sectionsFrom } from './sections';
import { addTrack, barCount, makeClip, mixTrack, putClip, renameTrack, type Clip, type Note, type Song, type Track } from './song';
import { secondsBetween } from './songTime';
import { firstSound } from './takeRounds';
import { placedClips } from './timeline';
import type { Patch } from './types';

/** The parts a recording is rebuilt from, in the order of their tracks. */
export const REBUILT = ['drums', 'bass', 'chords', 'lead'] as const;
export type RebuiltPart = (typeof REBUILT)[number];
/** What their tracks are called. */
export const REBUILT_NAMES: Record<RebuiltPart, string> = { drums: 'Drums', bass: 'Bass', chords: 'Chords', lead: 'Lead' };
/** The instruments of the app that play them at first, by name: plain ones, that fit most music. */
export const REBUILT_WITH: Record<RebuiltPart, string> = { drums: 'GM drum kit', bass: 'Finger bass', chords: 'Electric grand piano', lead: 'Electric grand piano' };

/** What was found of a part: whether there is anything to write, whether it is sure enough to be written unasked, and what to say of it. */
export interface PartFound { there: boolean; sure: boolean; about: string }
/** Everything heard that tracks can be made of. rhythm: where in a bar the chords are struck, none for held ones. */
export interface RebuildHeard { way: WayHeard; drums: WrittenNotes; bass: WrittenNotes; lead: WrittenNotes; rhythm: number[]; form: PartOfForm[]; found: Record<RebuiltPart, PartFound> }

/** Hears the parts of music counted in one way. */
export function rebuildHeard({ course }: MusicHeard, way: WayHeard, hits: readonly DrumHit[]): RebuildHeard {
  const { beat, harmony } = way, { rows, notes: drums } = drumPart(hits, beat), bass = bassPart(course, beat).notes, lead = leadOf(course, beat), rhythm = chordRhythm(course, way);
  const named = (sure: boolean) => rows.filter(r => r.sure === sure).map(r => DRUM_ROWS[r.row]).join(', '), unsure = named(false), chords = harmony.chords.some(c => c.kind !== 'none');
  return {
    way, rhythm, form: formOf(course, beat), drums: { notes: drums, drums: true }, bass: { notes: bass }, lead: { notes: lead },
    found: {
      drums: { there: !!drums.length, sure: !!drums.length, about: `${drums.length ? `${named(true)}` : 'none that come back from bar to bar'}${unsure ? `; left out, as it is not sure: ${unsure}` : ''}` },
      bass: { there: !!bass.length, sure: !!bass.length, about: bass.length ? `${bass.length} notes; some may be wrong, or an octave off` : 'none that stands out' },
      chords: { there: chords, sure: chords && harmony.sure, about: !chords ? 'none found' : `${harmony.sure ? '' : 'not sure; '}${rhythm.length ? 'struck where the recording grows louder' : 'held, as no rhythm stands out'}` },
      lead: { there: !!lead.length, sure: !!lead.length, about: lead.length ? `${lead.length} notes, only in the bars where one voice stands out` : 'left out, as no voice stands out clearly' },
    },
  };
}

/** The chords of the row between two beats as a clip: struck in this rhythm in every bar, and at each new chord, and each held until the next. */
export function chordsStruck(s: Song, from: number, to: number, rhythm: readonly number[]): Clip | undefined {
  const notes: Note[] = [], spans = chordSpans(s).filter(c => c.kind !== 'none' && c.end > from && c.beat < to), start = Math.max(from, spans[0]?.beat ?? from);
  for (const c of spans) {
    const a = Math.max(from, c.beat), b = Math.min(to, c.end), at = [a];
    for (let bar = barAt(s, a); bar.start < b; bar = barAt(s, bar.end)) at.push(...rhythm.map(r => bar.start + r).filter(t => t > a + 0.2 && t < b - 0.2 && t < bar.end));
    at.forEach((t, i) => { for (const pitch of chordPitches(c)) notes.push({ pitch, start: t - start, length: (at[i + 1] ?? b) - t, vel: i ? CHORD_VEL * 0.9 : CHORD_VEL }); });
  }
  if (!notes.length) return undefined;
  const clip = makeClip(start, Math.min(to, spans[spans.length - 1].end) - start, notes);
  return { ...clip, follow: writtenOver(clip, 'shape', s) };
}

/** The song with a stored sample on a track of its own, after all there is, and the clip that plays it: to rebuild it from there. A song with nothing in it yet has it from its first bar on. */
export function withSampleTrack(s: Song, take: Pick<AudioTake, 'sample' | 'secs'>, name: string, palette: readonly string[]): { song: Song; clipId: string } {
  const [only] = s.tracks, bare = s.tracks.length === 1 && !only.clips.length && !only.instrument.modules.length && !only.slots, holds = s.tracks.some(t => t.clips.length);
  const song = bare ? s : addTrack(s, { modules: [], cables: [] }, palette), { id } = song.tracks[song.tracks.length - 1], clip = audioClip(s, holds ? beatOfBar(s, barCount(s) + 1) : 0, take);
  return { song: putClip(renameTrack(song, id, name), id, clip), clipId: clip.id };
}

/** Where in its recording some bars of the song are, for whoever compares the two: every so many bars, as “bar 9 at 16.40 s”. */
export function barsInRecording(s: Song, clipId: string, every = 8): string[] {
  const c = placedClips(s, [clipId])[0]?.clip, out: string[] = [];
  if (!c || !isAudioClip(c)) return out;
  const first = firstSound(s, c.start, c.audio), pace = paceOf(s, c.audio, first), end = c.start + c.length;
  for (let bar = barNumberAt(s, c.start); beatOfBar(s, bar) < end; bar += every) { const beat = beatOfBar(s, bar); if (beat >= first) out.push(`bar ${bar} at ${secondsBetween(pace, first, beat).toFixed(2)} s`); }
  return out;
}

/** What to make. parts: those wanted; sections: whether to mark where the music changes; instruments: that play the parts; palette: the colours tracks take in turn. */
export interface RebuildWish extends Pick<HeardWish, 'key'> { parts: readonly RebuiltPart[]; sections: boolean; instruments: Record<RebuiltPart, Patch>; palette: readonly string[] }
/** The song made, the group in it, how many notes each part got, and whether the recording is muted now, so that the tracks are heard alone: it is where its track plays nothing else. */
export interface Rebuilt extends HeardPlace { group?: string; muted: boolean; made: { part: RebuiltPart; track: string; notes: number }[] }

/** The song rebuilt from the recording of a clip; undefined if it cannot be. */
export function rebuilt(s: Song, clipId: string, { way, drums, bass, lead, rhythm, form }: RebuildHeard, { key, parts, sections, instruments, palette }: RebuildWish): Rebuilt | undefined {
  const fitted = withHeard(s, clipId, { way, key, chords: parts.includes('chords') });
  if (!fitted) return undefined;
  const { clip: take, trackId } = placedClips(fitted.song, [clipId])[0], notesOf = { drums, bass, lead }, made: Rebuilt['made'] = [];
  let song = fitted.song;
  // The last comes first, as each goes right under the recording
  for (const part of [...REBUILT].reverse()) {
    if (!parts.includes(part)) continue;
    if (part === 'chords') {
      const clip = chordsStruck(song, take.start, take.start + take.length, rhythm);
      if (!clip) continue;
      const one = withTrackUnder(song, trackId, clip, REBUILT_NAMES.chords, instruments.chords, palette);
      song = one.song;
      made.unshift({ part, track: one.track, notes: clip.notes.length });
    } else {
      const one = withHeardTrack(song, clipId, notesOf[part], REBUILT_NAMES[part], instruments[part], palette);
      if (one) { song = one.song; made.unshift({ part, track: one.track, notes: one.notes }); }
    }
  }
  const at = song.tracks.findIndex(t => t.id === trackId) + 1, ids = new Set(made.map(m => m.track));
  let group: string | undefined;
  if (made.length) {
    // A recording that is in a group itself has its parts there with it, as a group is in no other
    const home = song.tracks[at - 1].group, top: Track = { id: uid('track'), name: 'Rebuilt', color: palette[song.tracks.length % palette.length], instrument: groupInstrument(), clips: [], vol: 1, pan: 0, isGroup: true };
    group = home ?? top.id;
    const tracks = song.tracks.map(t => (ids.has(t.id) ? inGroup(t, group) : t));
    song = { ...song, tracks: home ? tracks : [...tracks.slice(0, at), top, ...tracks.slice(at)] };
  }
  if (sections && form.length && !song.sections?.length) {
    // What sounds before the first whole bar belongs to the first part, and a part that begins before the clip does begins with it
    const from = barAt(song, take.start).start, end = barAt(song, take.start + take.length - 0.05).end, starts = form.map(p => fitted.bar + p.beat - fitted.beat);
    const placed = form.map((p, i) => ({ start: i ? Math.max(from, starts[i]) : from, name: `Part ${String.fromCharCode(65 + (p.like % 26))}` })).filter((p, i) => p.start < end && !(starts[i + 1] <= from));
    if (placed.length > 1) song = { ...song, sections: sectionsFrom(placed, end) };
  }
  const muted = !!group && song.tracks[at - 1].clips.length === 1;
  if (muted) song = mixTrack(song, trackId, { mute: true });
  return { ...fitted, song, group, made, muted };
}
