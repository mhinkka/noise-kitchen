// A song in few words, for the assistant to improve without having to ask for it track by track: what each track is, how it is played and
// mixed, and where in the song it plays how much. No notes are listed, so that also a large song stays small. See decision 69.
import { lyricsInShort } from './lyricOps';
import { lyricNames } from '../lyricSets';
import { barNumberAt, barsBetween, beatOfBar } from '../bars';
import { gmLabel, type GmProgram } from '../generalMidi';
import { chordName } from '../chords';
import { instrumentName } from '../instrumentInfo';
import { MAX_LIVE_VOICES, voicesAtOnce } from '../midiImport';
import { keyAt, keyName } from '../scales';
import { placedSections } from '../sections';
import { duckSource } from '../ducking';
import { effectTracks } from '../sends';
import { barCount, trackName, type Song, type Clip, type Track } from '../song';
import { playsDrums, playsSeveral, trackNotes } from '../songPlayback';
import { barBeat } from '../songTime';
import { playsChords } from './keepRule';
import { canAutomate, stepped } from '../automation';
import { groupOf } from '../moduleGroups';
import { defOf } from '../subpatch';
import { levels } from '../subPath';
import { linesOfTrack } from '../trackLines';
import { moduleLabel, panText, pct, pitchText } from './songReader';

/** What is known of a track beyond the song: the program its MIDI file asked for, whether the user chose its instrument by hand, and whether it plays samples of the file itself. */
export interface TrackOrigin { gm?: GmProgram; byHand?: boolean; ownSamples?: boolean }

/** The most stretches a song is told in, and the bars of the shortest where it has no sections. */
const MAX_STRETCHES = 24, STRETCH_BARS = 8;
/** The most chords and tempo changes listed. */
const MAX_LISTED = 48;

/** A stretch of the song, in beats, and its name. */
interface Stretch { name: string; from: number; to: number }

/** The song's sections, or if it has none, or too many, stretches of as many bars as keep them few. */
export function stretchesOf(s: Song): Stretch[] {
  const sections = s.sections ? placedSections(s) : [];
  if (sections.length > 1 && sections.length <= MAX_STRETCHES) return sections.map(x => ({ name: x.name, from: x.start, to: x.end }));
  const bars = barCount(s);
  let each = STRETCH_BARS;
  while (bars / each > MAX_STRETCHES) each *= 2;
  return Array.from({ length: Math.ceil(bars / each) }, (_, i) => ({
    name: `bars ${i * each + 1}–${Math.min(bars, (i + 1) * each)}`, from: beatOfBar(s, i * each + 1), to: beatOfBar(s, (i + 1) * each + 1),
  }));
}

/** A knob's value without needless decimals. */
const tidy = (v: number) => Math.round(v * 1000) / 1000;

/** A list cut to what is worth telling. */
const some = (list: readonly string[]) => list.slice(0, MAX_LISTED).join(', ') + (list.length > MAX_LISTED ? ` and ${list.length - MAX_LISTED} more` : '');

/** One track in one line. */
function trackLine(s: Song, t: Track, stretches: readonly Stretch[], origin?: TrackOrigin): string {
  const notes = trackNotes(s, t), drums = playsDrums(t.instrument), pitches = notes.map(n => n.pitch);
  const lanes = [...new Set(t.clips.flatMap(c => Object.keys(c.lanes ?? {})))];
  const lines = linesOfTrack(t).map(l => l.name);
  const recordings = t.clips.filter((c: Clip) => c.kind === 'audio'), toLaunch = Object.keys(t.slots ?? {}).length;
  const sends = Object.entries(t.sends ?? {}).map(([id, v]) => `${pct(v)} to ${id}`);
  return [
    `- ${t.id} “${trackName(t)}”: played by “${instrumentName(t.instrument)}”${origin?.byHand ? ' (chosen by the user: keep it)' : origin?.ownSamples ? ' (the file’s own samples: keep it)' : ''}`,
    origin?.gm !== undefined && `the file asked for ${gmLabel(origin.gm)}`,
    `volume ${pct(t.vol)}`, `pan ${panText(t.pan)}`,
    t.isGroup ? 'a group, which the sound of its tracks goes through' : t.group !== undefined && `in the group ${t.group}`,
    sends.length > 0 && `sends ${sends.join(', ')}`,
    t.duck && duckSource(s, t) && `ducks by ${t.duck.depth} dB under ${t.duck.by}`,
    lanes.length > 0 && `lanes that move ${lanes.join(', ')}`,
    lines.length > 0 && `lines followed by ${lines.join(', ')}`,
    ...(notes.length ? [
      drums ? 'drums' : `${playsChords(notes) ? 'chords' : 'a single line'}, ${pitchText(pitches.reduce((a, b) => Math.min(a, b)))} to ${pitchText(pitches.reduce((a, b) => Math.max(a, b)))}`,
      !drums && !playsSeveral(t.instrument) && 'its instrument plays one note at a time',
      `${notes.length} notes, average velocity ${pct(notes.reduce((sum, n) => sum + n.vel, 0) / notes.length)}`,
      `notes by stretch: ${stretches.map(x => notes.filter(n => n.start >= x.from && n.start < x.to).length).join(' ')}`,
    ] : recordings.length ? [] : ['no notes']),
    recordings.length > 0 && `plays recordings, whose clips lie by stretch: ${stretches.map(x => recordings.filter(c => c.start < x.to && c.start + c.length > x.from).length).join(' ')}`,
    toLaunch > 0 && `${toLaunch} clips to launch by hand, apart from the timeline`,
    t.mute && 'muted', t.off && 'switched off', t.solo && 'soloed',
  ].filter(Boolean).join('; ');
}

/** The most bars whose harmony is told, and the most pitch classes of each. */
const MAX_HARMONY_BARS = 300, MAX_PITCHES = 4;

/** What sounds in each bar, for writing parts that fit: its lowest note, and the pitch classes that sound longest. Drums do not count. */
export function harmonyOutline(s: Song): string {
  const notes = s.tracks.filter(t => !playsDrums(t.instrument)).flatMap(t => trackNotes(s, t));
  const bars = Math.min(barCount(s), MAX_HARMONY_BARS), weights = Array.from({ length: bars }, () => new Map<number, number>()), lowest = Array.from({ length: bars }, () => Infinity);
  for (const n of notes) {
    for (const { index: bar, start, end } of barsBetween(s, n.start, n.end)) {
      if (bar >= bars) break;
      const share = Math.min(n.end, end) - Math.max(n.start, start);
      weights[bar].set(n.pitch % 12, (weights[bar].get(n.pitch % 12) ?? 0) + share);
      lowest[bar] = Math.min(lowest[bar], n.pitch);
    }
  }
  return weights.map((w, bar) => {
    const longest = [...w].sort((a, b) => b[1] - a[1]).slice(0, MAX_PITCHES).map(([p]) => pitchText(60 + p).replace(/\d+$/, ''));
    return `${bar + 1}: ${longest.length ? `${pitchText(lowest[bar])} | ${longest.join(' ')}` : '–'}`;
  }).join('\n');
}

/** The families of modules whose knobs are worth moving along a song, and the module among them that only opens and closes. */
const MOVING_FAMILIES = ['filter', 'fx'], NOT_MOVED = 'vca';

/** The knobs worth a line, filters' and effects', by track, with their values and ranges as setLine takes them: so that no instrument need be read for it. */
export function knobsToMove(s: Song): string {
  return s.tracks.flatMap(t => {
    const modules = levels(t.instrument).flatMap(({ patch, path }) => patch.modules.flatMap(m => {
      if (!MOVING_FAMILIES.includes(groupOf(m.type).id) || m.type === NOT_MOVED) return [];
      const knobs = defOf(m).params.filter(p => canAutomate(p) && !stepped(p));
      return knobs.length ? [`${path.prefix}${m.id} (${moduleLabel(m)}): ${knobs.map(p => `${p.label || p.id} ${tidy(m.params[p.id] ?? p.def)} (${p.min} to ${p.max})`).join(', ')}`] : [];
    }));
    return modules.length ? [`- ${t.id} “${trackName(t)}”: ${modules.join('; ')}`] : [];
  }).join('\n');
}

/** The song in few words. origins: what is known of its tracks from the file, by track id. */
export function songDigest(s: Song, origins: ReadonlyMap<string, TrackOrigin> = new Map()): string {
  const stretches = stretchesOf(s), effects = effectTracks(s);
  const voices = voicesAtOnce(s.tracks.map(t => ({ gm: playsDrums(t.instrument) ? 'drums' : 1, notes: trackNotes(s, t).map(n => ({ ...n, length: n.end - n.start })) })));
  return [
    `Name: ${s.name?.trim() || 'Untitled song'}`,
    s.desc?.trim() && `Description: ${s.desc.trim()}`,
    `Tempo: ${s.bpm} BPM${s.tempos?.length ? `, changing ${s.tempos.length} times` : ''}; ${s.beatsPerBar} beats to a bar${s.meters ? ` at the start, then ${some(s.meters.map(m => `${m.beatsPerBar} from bar ${barNumberAt(s, m.beat)}`))}` : ''}; ${barCount(s)} bars; master volume ${pct(s.vol ?? 1)}`,
    `Key: ${s.key ? keyName(s.key) : 'not marked'}${s.keys ? `${s.key ? '' : ' at the start'}, then ${some(s.keys.map(k => `${keyName(k)} from bar ${barNumberAt(s, k.beat)}`))}` : ''}`,
    s.chords?.length && `Chords: ${some(s.chords.map(c => `${chordName(c, keyAt(s, c.beat))} at ${barBeat(c.beat, s)}`))}`,
    lyricsInShort(s) && `Lyrics: ${lyricsInShort(s)}${s.lyricSets ? `; the song has several, of which one shows: ${lyricNames(s).join(', ')}` : ''}`,
    `Sections: ${s.sections?.length ? 'named' : 'none named'}. The stretches counted below: ${stretches.map(x => x.name).join(', ')}`,
    `Most notes at once: ${voices}. An ordinary computer plays about ${MAX_LIVE_VOICES} without crackling.`,
    `Effect tracks: ${effects.length ? effects.map(t => `${t.id} “${trackName(t)}”`).join(', ') : 'none'}`,
    'Tracks:', ...s.tracks.map(t => trackLine(s, t, stretches, origins.get(t.id))),
  ].filter(Boolean).join('\n');
}
