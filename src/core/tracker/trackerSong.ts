// Makes a song of a tracker module: what was heard as it played (play.ts), on a track for each of its instruments, in a clip for each pattern. Pure
// rules; ui/trackerImport shows them, and stores the samples. See decision 84 and docs/tracker-plan.md.
import { CABLE_COLORS, SECTION_COLORS } from '../cableColors';
import type { Line } from '../automation';
import { MAX_LANE_POINTS, type Lanes, type LanePoint } from '../lanes';
import { fitDesc, plain } from '../midiAbout';
import { coarser, cutClip, headroom, NOTE_PEAK, tidy } from '../midiImport';
import { uid } from '../patch';
import { thinLine } from '../recordedLine';
import { MASTER_PARAM, MIN_LENGTH, type Clip, type Note, type Song, type SongSection, type Track } from '../song';
import type { Patch } from '../types';
import { trackerInstrument, type TrackNeeds } from './instrument';
import type { TrackerModule } from './module';
import { playThrough, type GlobalMove, type HeardNote, type HeardRow } from './play';
import { timingOf, type Timing } from './timing';

/** What an instrument plays on one track. sample: the one it plays most; samples: all it has. pan: that of the track. See TrackNeeds for the others. */
export interface TrackerPart extends TrackNeeds { instrument: number; sample: number; samples: number[]; notes: Note[]; pan: number; clips: Clip[] }
/** What a module comes to: its parts, its time, its sections, what a song cannot hold in words for the user, and what it says of itself. loop: where it goes round; global: its volume and the line that follows, if it has one; tick: how long a tick takes, in seconds, for most of it. */
export interface TrackerSong extends Omit<Timing, 'beats' | 'rowsPerBeat'> {
  module: TrackerModule; global: { vol: number; line?: Line }; tick: number; parts: TrackerPart[]; sections: SongSection[]; loop?: { start: number; end: number }; remarks: string[]; about?: string; beats: number; secs: number;
}

/** How far apart the channels of a MOD file are unless asked otherwise: half as far as on the Amiga, whose left and right were wholly apart, which suits headphones. */
export const USUAL_WIDTH = 0.5;
/** Four beats to a bar, as nearly all of these files count. */
const BEATS_PER_BAR = 4;
/** The most notes of one track at once: as many as KEYS plays. */
const MOST_VOICES = 8;
/** The smallest change of a lane that is kept: of the bend in semitones, and of the others. */
const FINEST_BEND = 0.01, FINEST = 0.004;
/** How much room the clips may take in the browser, in characters, and how much coarser the lanes become to fit it. */
const MOST_ROOM = 2_000_000, COARSER = [1, 8, 30];
/**
 * How much louder a note at full scale comes out than what the master limiter lets through untouched: samples of trackers are often as loud as
 * they can be, and the limiter would press them together all the time (measured).
 */
const LOUDEST = 1.5;
const HAIR = 1e-6;
/** A change of the volume of everything that is a jump, not a step of a slide. */
const JUMP = 0.1;

/** Notes that can be on one track, in order. */
interface Draft { instrument: number; rings: boolean; notes: HeardNote[]; sounding: HeardNote[]; voices: number }

/** Whether a note stays as it starts, so that others can sound on its track. */
const steady = (n: HeardNote) => n.moves.length === 1;
/** Whether two notes can sound together on a track: its lanes move all its notes, and each pitch sounds once. */
const agree = (a: HeardNote, b: HeardNote) => a.pitch !== b.pitch && steady(a) && steady(b) && a.moves[0].bend === b.moves[0].bend && a.moves[0].pan === b.moves[0].pan
  && (a.start !== b.start || a.skip === b.skip);

/** Shares the notes of each instrument out, those that ring on apart from those that are cut off, as it is made for one or the other: on one track, and more only where its notes do not go together. A channel keeps to its track, and a place in the stereo too, where it can. */
function drafts(notes: readonly HeardNote[]): Draft[] {
  const all: Draft[] = [];
  for (const n of notes) {
    const own = all.filter(d => d.instrument === n.instrument && d.rings === n.rings);
    for (const d of own) d.sounding = d.sounding.filter(x => x.tail > n.start);
    const fits = own.filter(d => d.sounding.length < MOST_VOICES && d.sounding.every(x => agree(x, n)));
    const last = (d: Draft) => d.notes[d.notes.length - 1];
    let d = fits.find(x => last(x).channel === n.channel) ?? fits.find(x => last(x).moves[0].pan === n.moves[0].pan) ?? fits[0];
    if (!d) all.push((d = { instrument: n.instrument, rings: n.rings, notes: [], sounding: [], voices: 0 }));
    d.notes.push(n);
    d.sounding.push(n);
    d.voices = Math.max(d.voices, d.sounding.length);
  }
  return all.sort((a, b) => a.instrument - b.instrument || Number(a.rings) - Number(b.rings));
}

/** A stretch of the song that one pattern plays. */
interface Stretch { pattern: number; start: number; end: number }

function stretches(rows: readonly HeardRow[], beats: Float64Array): Stretch[] {
  const out: (Stretch & { order: number })[] = [];
  for (const r of rows) {
    const last = out[out.length - 1], end = tidy(beats[r.tick + r.ticks]);
    if (last?.order === r.order) last.end = end; else out.push({ order: r.order, pattern: r.pattern, start: tidy(beats[r.tick]), end });
  }
  return out;
}

/** A section for each pattern that starts on a bar line; one that does not belongs to the section before it. */
function sectionsOf(played: readonly Stretch[]): SongSection[] {
  const onBar = played.filter(p => Math.abs(p.start / BEATS_PER_BAR - Math.round(p.start / BEATS_PER_BAR)) < 1e-4);
  const end = Math.ceil((played[played.length - 1]?.end ?? 0) / BEATS_PER_BAR - 1e-4) * BEATS_PER_BAR;
  return onBar.map((p, i) => ({ name: `Pattern ${p.pattern}`, length: Math.round((onBar[i + 1]?.start ?? end) - Math.round(p.start)), color: SECTION_COLORS[p.pattern % SECTION_COLORS.length] }))
    .filter(x => x.length > 0);
}

/** The notes of a track and its lanes, in beats from the start of the song. pan: that of the track, if it stays there all along. */
function movement(d: Draft, beats: Float64Array, finest: number): { notes: Note[]; lanes: Lanes; pan: number } {
  const lanes: Record<'bend' | 'mod' | 'vol' | 'pan', LanePoint[]> = { bend: [], mod: [], vol: [], pan: [] };
  const move = (kind: keyof typeof lanes, beat: number, value: number) => {
    const points = lanes[kind];
    if (points[points.length - 1]?.[0] === beat) points.pop();
    points.push([beat, value]);
  };
  const notes = d.notes.map((n): Note => {
    const loudest = n.moves.reduce((a, m) => Math.max(a, m.vol), 0), start = tidy(beats[n.start]);
    for (const m of n.moves) {
      const at = tidy(beats[m.tick]);
      move('bend', at, m.bend);
      move('vol', at, m.vol / loudest);
      move('pan', at, m.pan);
    }
    move('mod', start, Math.round(n.skip * 1e6) / 1e6);
    return { pitch: n.pitch, start, length: Math.max(MIN_LENGTH, tidy(beats[n.end] - beats[n.start])), vel: Math.round(loudest * 1000) / 1000 };
  });
  const [first] = lanes.pan, still = lanes.pan.every(p => p[1] === first[1]);
  return {
    notes, pan: still ? first[1] : 0,
    lanes: {
      ...(lanes.bend.some(p => p[1]) ? { bend: coarser(lanes.bend, FINEST_BEND * finest, 0) } : {}),
      ...(lanes.vol.some(p => p[1] < 1) ? { vol: coarser(lanes.vol, FINEST * finest, 1) } : {}),
      ...(lanes.mod.some(p => p[1]) ? { mod: lanes.mod } : {}), ...(still ? {} : { pan: coarser(lanes.pan, FINEST * finest, 0) }),
    },
  };
}

/** A clip for each pattern a track has notes in. Two become one where a note goes on from one into the next, so that it is not cut. */
function clipsOf(notes: readonly Note[], lanes: Lanes, played: readonly Stretch[]): Clip[] {
  const out: { notes: Note[]; start: number; end: number; until: number }[] = [];
  let i = 0;
  for (const p of played) {
    const mine: Note[] = [], last = out[out.length - 1];
    while (i < notes.length && notes[i].start < p.end - HAIR) mine.push(notes[i++]);
    const until = mine.reduce((e, n) => Math.max(e, n.start + n.length), 0);
    if (last && last.end === p.start && last.until > p.start + HAIR) { last.notes.push(...mine); last.end = p.end; last.until = Math.max(last.until, until); }
    else if (mine.length) out.push({ notes: mine, start: p.start, end: p.end, until });
  }
  return out.map(c => cutClip(c.notes, lanes, c.start, c.end));
}

/** The volume of everything: one for all of the song, or a line for the master volume. A jump is two points on one beat. */
function globalOf(moves: readonly GlobalMove[], beats: Float64Array): TrackerSong['global'] {
  if (moves.every(m => m.vol === moves[0].vol)) return { vol: moves[0].vol };
  const points = moves.flatMap(({ tick, vol }, i): LanePoint[] => {
    const at = tidy(beats[tick]), was = moves[i - 1];
    // Up to a step of a slide it stays as it was
    return !was ? [[at, vol]] : Math.abs(vol - was.vol) > JUMP ? [[at, was.vol], [at, vol]] : [...(was.tick < tick - 1 ? [[tidy(beats[tick - 1]), was.vol] as LanePoint] : []), [at, vol]];
  });
  return { vol: 1, line: thinLine(points, MASTER_PARAM).slice(0, MAX_LANE_POINTS) };
}

/** How long a tick takes for most of the song, in seconds, and whether that is so for nearly all of it. */
function usualTick(rows: readonly HeardRow[]): { secs: number; steady: boolean } {
  const by = new Map<number, number>();
  for (const r of rows) { const t = Math.round(r.secs / r.ticks * 1e6) / 1e6; by.set(t, (by.get(t) ?? 0) + r.secs); }
  const all = [...by].sort((a, b) => b[1] - a[1]), [secs, most] = all[0] ?? [0.02, 0], total = all.reduce((t, x) => t + x[1], 0);
  return { secs, steady: most >= 0.9 * total };
}

const times = (n: number) => (n === 1 ? 'Once' : `${n} times`);

/** What the file says about itself, as Markdown: its title, its kind, and the names of its instruments and samples, where their authors often wrote to the listener. */
function aboutTracker(m: TrackerModule): string | undefined {
  const own = m.instruments.map(s => s.name.trim()).filter(Boolean), names = [...own, ...m.samples.map(s => s.name.trim()).filter(n => n && !own.includes(n))];
  return fitDesc([...(m.title ? [`**Title:** ${plain(m.title)}`] : []), `**File:** ${m.kind}`, ...(names.length ? [`**Texts of its ${m.xm ? 'instruments' : 'samples'}:**\n${names.map(n => `- ${plain(n)}`).join('\n')}`] : [])].join('\n\n'));
}

/** Works out the song of a module, or why there is none. width: how far apart its channels are, where 1 is as on the Amiga. */
export function trackerSong(m: TrackerModule, width: number): TrackerSong | { error: string } {
  const heard = playThrough(m, width);
  if (!heard.notes.length) return { error: heard.lost.adlib ? 'That tracker file plays only the AdLib sound chip, which has no samples to open.' : 'That tracker file plays no notes.' };
  const { beats, rowsPerBeat, ...time } = timingOf(heard.rows, heard.ticks), played = stretches(heard.rows, beats), shared = drafts(heard.notes);
  const { secs: tick, steady: even } = usualTick(heard.rows);
  const partsAt = (finest: number) => shared.map((d): TrackerPart => {
    const { notes, lanes, pan } = movement(d, beats, finest), ins = m.instruments[d.instrument], samples = [...new Set(ins.zones.map(z => z.sample))];
    const own = ins.name.trim() || (samples.length === 1 && m.samples[samples[0]].name.trim()) || `${m.xm ? 'Instrument' : 'Sample'} ${d.instrument + 1}`;
    const nth = shared.filter(x => x.instrument === d.instrument).indexOf(d) + 1, plays = (s: number) => d.notes.reduce((n, x) => n + (x.sample === s ? 1 : 0), 0);
    return { instrument: d.instrument, rings: d.rings, samples, sample: samples.reduce((a, b) => (plays(b) > plays(a) ? b : a)), name: nth > 1 ? `${own} ${nth}` : own, notes, pan, clips: clipsOf(notes, lanes, played), voices: d.voices, offsets: !!lanes.mod };
  });
  const room = (parts: readonly TrackerPart[]) => JSON.stringify(parts.map(p => p.clips)).length;
  let level = 0, parts = partsAt(COARSER[0]), size = room(parts);
  while (size > MOST_ROOM && level + 1 < COARSER.length) { parts = partsAt(COARSER[++level]); size = room(parts); }
  const { lost } = heard, end = beats[heard.ticks];
  const remarks = [
    ...(m.damaged ? ['The file is damaged or cut short. What could be read is here.'] : []),
    ...(heard.cut ? ['The file is very long, or never ends. Its first part is here.'] : []),
    ...(rowsPerBeat !== 4 ? [`It is written with ${rowsPerBeat} rows to a beat here, as its tempo would not fit a song otherwise.`] : []),
    ...(lost.adlib ? [`${lost.adlib === 1 ? 'One note is' : `${lost.adlib.toLocaleString('en')} notes are`} for the AdLib sound chip, which has no samples. ${lost.adlib === 1 ? 'It is' : 'They are'} left out.`] : []),
    ...(lost.filter ? [`${times(lost.filter)} it switches the filter of the Amiga, which is left out.`] : []),
    ...(lost.invert ? [`${times(lost.invert)} it changes a sample while that plays, which is left out.`] : []),
    ...(lost.pan ? [`${times(lost.pan)} it has an effect for panning, which the Amiga does not know. It is left out.`] : []),
    ...(lost.far ? [`${times(lost.far)} a note slides further than a note can bend here, and starts again on the way.`] : []),
    ...(lost.envelope ? [`${times(lost.envelope)} it jumps to another place in an envelope, which is left out.`] : []),
    ...(!even && parts.some(p => m.instruments[p.instrument].vol || m.instruments[p.instrument].pan) ? ['Its envelopes keep the pace that most of the song has, though its tempo changes.'] : []),
    ...(level ? ['It has very many slides and vibratos, so small steps of them are left out to save room.'] : []),
    ...(size > MOST_ROOM ? ['The song is very large, and this browser may not be able to keep it. Save it as a file from Song properties.'] : []),
  ];
  const back = heard.again === undefined ? undefined : tidy(beats[heard.rows[heard.again].tick]), about = aboutTracker(m);
  return {
    module: m, global: globalOf(heard.global, beats), tick, ...time, parts, sections: sectionsOf(played), remarks, ...(about ? { about } : {}), beats: end, secs: heard.rows.reduce((t, r) => t + r.secs, 0),
    ...(back !== undefined && end - back >= MIN_LENGTH ? { loop: { start: back, end: tidy(end) } } : {}),
  };
}

/** Tracks for some parts, coloured in turn from a place in the palette. ids: the ids the samples are stored under, by their number in the module. */
function tracksOf(t: TrackerSong, parts: readonly TrackerPart[], ids: ReadonlyMap<number, string>, palette: readonly string[], first: number): Track[] {
  const peak = (p: TrackerPart) => p.samples.reduce((most, s) => t.module.samples[s].data.reduce((a, x) => Math.max(a, Math.abs(x)), most), 0) / 32768;
  const down = t.global.vol * headroom(parts.map(p => ({ notes: p.notes, vol: peak(p) * LOUDEST / NOTE_PEAK })));
  return parts.map((p, i) => ({
    id: uid('track'), name: p.name, color: palette[(first + i) % palette.length], instrument: trackerInstrument(t.module, t.module.instruments[p.instrument], ids, t.tick, p) as Patch,
    clips: p.clips.map(c => ({ ...c, id: uid('clip') })), vol: Math.round(down * 1000) / 1000, pan: p.pan,
  }));
}

/** A new song of some parts of a module, at least one. */
export const songOfTracker = (t: TrackerSong, name: string, parts: readonly TrackerPart[], ids: ReadonlyMap<number, string>, palette: readonly string[] = CABLE_COLORS): Song => ({
  name, ...(t.about ? { desc: t.about } : {}), bpm: t.bpm, ...(t.tempos ? { tempos: t.tempos } : {}), ...(t.swing ? { swing: t.swing } : {}), beatsPerBar: BEATS_PER_BAR,
  ...(t.sections.length ? { sections: t.sections } : {}), ...(t.loop ? { loop: { ...t.loop, off: true } } : {}), ...(t.global.line ? { auto: { vol: t.global.line } } : {}), tracks: tracksOf(t, parts, ids, palette, 0),
});

/** A song with some parts of a module as further tracks. It keeps its own tempo and bars. */
export const addTracker = (s: Song, t: TrackerSong, parts: readonly TrackerPart[], ids: ReadonlyMap<number, string>, palette: readonly string[] = CABLE_COLORS): Song =>
  ({ ...s, tracks: [...s.tracks, ...tracksOf(t, parts, ids, palette, s.tracks.length)] });
