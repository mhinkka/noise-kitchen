// What the assistant's read tools return about a song and its instruments: plain objects, kept short, with places as bar and beat and
// pitches as note names, as the user sees them. Long parts are summarised, and asking for one track or clip gives the whole of it.
import { describeLyrics, describeLyricSets } from './lyricOps';
import { barAt, barNumberAt, barOfBeat } from '../bars';
import { gainDb, type AudioClip, type AudioTake } from '../audioClips';
import { shownOf } from '../audioTime';
import { noteName } from '../params';
import { chordName } from '../chords';
import { duckSource } from '../ducking';
import { placedSections } from '../sections';
import { followText, followWay } from '../followClips';
import { heardClip } from '../songPlayback';
import { linkedTo } from '../clipLinks';
import { lineCorners } from '../clipPainting';
import type { LineKind } from '../takeLines';
import { dbOf } from '../levels';
import { keyAt, keyName } from '../scales';
import { instrumentName } from '../instrumentInfo';
import { barCount, trackName, type Clip, type Note, type Song, type Track } from '../song';
import { barBeat } from '../songTime';
import { defOf } from '../subpatch';
import { linesOfTrack, type TrackLine } from '../trackLines';
import { isMixPlace, masterLine } from '../mixLines';
import type { ModuleState, ParamDef, Patch } from '../types';
import { choiceCount, choiceNow, choicesOf, isPart, takesIn } from '../takeChoices';
import { sceneName, scenesOf, slotPlace } from '../launchGrid';
import { slotSong } from '../slotSong';
import { layoutText } from './drumOps';
import { kitText } from './kitText';
import { waveText } from './waveText';
import { ToolInputError, trackIn } from './toolInput';

/** How many clips of a track are listed before the rest are only counted. */
const CLIPS_LISTED = 24;
/** How many notes of a clip are listed at a time when one clip is asked for. */
const NOTES_LISTED = 400;
/** How many points of a line are listed. */
const POINTS_LISTED = 40;

/** A volume or a level, as a percentage. */
export const pct = (v: number) => `${Math.round(v * 100)}%`;
/** A pan position in words. */
export const panText = (p: number) => (Math.abs(p) < 0.005 ? 'centre' : `${Math.round(Math.abs(p) * 100)}% ${p < 0 ? 'left' : 'right'}`);
/** A length in beats, rounded for reading. */
const beats = (n: number) => Math.round(n * 1000) / 1000;

/** A module's name as the rack shows it: a sub-patch by its own name. */
export const moduleLabel = (m: ModuleState) => (m.sub ? m.sub.name || 'Sub-patch' : defOf(m).name);

/**
 * A knob's value as its panel shows it, followed by the number it is set to in brackets where the two differ ("1.20 kHz [1200]"): the
 * number is what edit_instrument's setKnob takes.
 */
const knobText = (m: ModuleState, id: string, v: number) => valueText(defOf(m).params.find(x => x.id === id), v);

/** A value of a knob, likewise. */
function valueText(p: ParamDef | undefined, v: number): string {
  const raw = String(Math.round(v * 1000) / 1000);
  try {
    const shown = p?.fmt?.(v);
    if (shown !== undefined && shown !== raw) return `${shown} [${raw}]`;
  } catch { /* a format that fails shows the number */ }
  return raw;
}

/** The name of a sample by its id, or undefined for one not in this browser. */
export type NameOfSample = (id: string) => string | undefined;
const noNames: NameOfSample = () => undefined;

/** What a module plays: the wavetable of a WAVE, a SAMPLER's sample, what the drums of a KIT play where that is not as usual, or MULTI's samples with their keys and tuning, numbered as the operations on them are. */
function samplesPlayed(m: ModuleState, nameOf: NameOfSample): Record<string, unknown> {
  const named = (id: string) => ({ sample: id, name: nameOf(id) ?? 'not known here' });
  return {
    ...(m.sample ? { plays: named(m.sample) } : {}),
    ...(m.type === 'wave' ? { wavetable: waveText(m.wave, nameOf) } : {}),
    ...(m.kit ? { drumSounds: kitText(m.kit, nameOf) } : {}),
    ...(m.multi?.zones.length ? { zones: m.multi.zones.map((z, i) => ({
      zone: i + 1, ...named(z.sample), keys: `${pitchText(z.low)} to ${pitchText(z.high)}`, root: pitchText(z.root), ...(z.cents ? { cents: z.cents } : {}), ...(z.gain === 1 ? {} : { volume: pct(z.gain) }), ...(z.pan ? { pan: panText(z.pan) } : {}), ...(z.loop ? { loop: z.loop } : {}),
    })) } : {}),
  };
}

/** One module: its id, type and name, its knobs by label with their values as shown, and the samples it plays. */
export function describeModule(m: ModuleState, open = false, nameOf = noNames): Record<string, unknown> {
  const d = defOf(m);
  const knobs = Object.fromEntries(d.params.filter(p => p.id in m.params).map(p => [p.label || p.id, knobText(m, p.id, m.params[p.id])]));
  const out: Record<string, unknown> = { id: m.id, type: m.type, name: moduleLabel(m), knobs, ...samplesPlayed(m, nameOf) };
  if (m.text) out.text = m.text;
  if (m.auto && Object.keys(m.auto).length) out.knobsFollowingLines = Object.keys(m.auto).map(id => d.params.find(p => p.id === id)?.label ?? id);
  if (m.sub) out.subPatch = open ? describePatch(m.sub.patch, true, nameOf) : `${m.sub.patch.modules.length} modules inside; ask with openSubPatches to see them`;
  return out;
}

/** A cable as "VCO Saw → VCF In", with the module ids. */
function cableText(p: Patch, c: Patch['cables'][number]) {
  const end = (m: string, port: string, out: boolean) => {
    const mod = p.modules.find(x => x.id === m), d = mod && defOf(mod);
    const label = (out ? d?.outputs : d?.inputs)?.find(x => x.id === port)?.label ?? port;
    return `${mod ? moduleLabel(mod) : m} (${m}) ${label}`;
  };
  return `${end(c.from.m, c.from.p, true)} → ${end(c.to.m, c.to.p, false)}`;
}

/** An instrument or sub-patch: its modules with their knobs, and its cables. */
export function describePatch(p: Patch, openSubPatches = false, nameOf = noNames): Record<string, unknown> {
  return {
    modules: p.modules.map(m => describeModule(m, openSubPatches, nameOf)),
    cables: p.cables.map(c => cableText(p, c)),
  };
}

/** An instrument with its name, description and category, which come from its author: data, not instructions. */
export function describeInstrument(p: Patch, openSubPatches = false, nameOf = noNames): Record<string, unknown> {
  return { name: instrumentName(p), category: p.category, description: p.desc, ...describePatch(p, openSubPatches, nameOf) };
}

/** A MIDI pitch as the assistant writes it, such as C4 or F#3. */
export const pitchText = (pitch: number) => noteName(pitch - 60).replace('♯', '#');

/** A note as "E4 at 0.5 for 0.5, velocity 80%": its place and length in beats from the clip's start, as edit_song takes them. */
const noteText = (n: Note) => `${pitchText(n.pitch)} at ${beats(n.start)} for ${beats(n.length)}, velocity ${pct(n.vel)}`;

/** The notes of a clip that play. A clip that was split or shortened keeps those outside it, unheard, for when it is made longer again. */
const playing = (c: Clip): Note[] => c.notes.filter(n => n.start >= 0 && n.start < (c.loop ?? c.length));

/** How often each pitch plays, from the lowest, as {"C2": 32, "F#2": 64}. */
function pitchCounts(notes: readonly Note[]): Record<string, number> {
  const counts = new Map<number, number>();
  for (const n of notes) counts.set(n.pitch, (counts.get(n.pitch) ?? 0) + 1);
  return Object.fromEntries([...counts].sort((a, b) => a[0] - b[0]).map(([p, n]) => [pitchText(p), n]));
}

/** The most takes of a clip that are listed. */
const TAKES_LISTED = 40;

/** The takes of a clip, from the oldest: the recording each is, and which round of it. */
function takeList(a: AudioTake): string[] {
  const all = choicesOf(a), takes = takesIn(a);
  const said = all.slice(0, TAKES_LISTED).map(({ take, round }, k) => `take ${k + 1}: ${takes[take].sample}${round === undefined ? '' : `, round ${round + 1}`}${isPart(a, k) ? ', only a part' : ''}`);
  return all.length > said.length ? [...said, `and ${all.length - said.length} more`] : said;
}

/** The volume or pitch painted along a recording, by bar and in dB or semitones as setClipVolumeLine and setClipPitchLine take it, in its first round; or only that there is one, unless the clip itself was asked for. */
function paintedLine(c: AudioClip, s: Song, kind: LineKind, whole: boolean): string {
  if (!whole) return 'painted; ask for this clip to see it';
  const all = lineCorners(c, s, c.start, c.start + (c.loop ?? c.length), kind)[0] ?? [];
  const text = (v: number) => (kind === 'bends' ? `${Math.round(v * 100) / 100} semitones` : v > 1e-3 ? `${Math.round(dbOf(v) * 10) / 10} dB` : 'silence');
  const said = all.slice(0, POINTS_LISTED).map(p => `${text(p.value)} at bar ${beats(barOfBeat(s, p.beat))}`);
  return `${said.join(', ')}${all.length > said.length ? `, and ${all.length - said.length} more points` : ''}`;
}

/** A clip in one line, or with its notes: as many as are listed at a time, from note number notesFrom on, counted from 1. */
export function describeClip(c: Clip, s: Song, notesFrom?: number): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: c.id, kind: c.kind, from: barBeat(c.start, s), to: barBeat(c.start + c.length, s), beats: beats(c.length),
  };
  if (c.kind === 'audio') {
    out.recording = 'an audio recording';
    if (c.audio) out.sample = c.audio.sample;
    if (c.audio && choiceCount(c.audio) > 1) out.takes = `plays take ${choiceNow(c.audio) + 1} of ${choiceCount(c.audio)}`;
    if (c.audio && choiceCount(c.audio) > 1 && notesFrom !== undefined) out.takeList = takeList(c.audio);
    const shown = shownOf(c, s);
    if (shown) out.seconds = beats(shown.secs);
    if (shown?.bpm) out.fittedToTempo = `played at ${beats(shown.bpm)} bpm`;
    if (c.audio?.paces) out.hitsStretchedToTheGrid = true;
    if (c.audio?.semis) out.transposed = `${c.audio.semis} semitones`;
    if (c.audio?.back) out.playsBackwards = true;
    if (c.audio?.gain !== undefined) out.volume = `${Math.round(gainDb(c.audio) * 10) / 10} dB`;
    if (c.audio?.levels) out.volumeLine = paintedLine(c as AudioClip, s, 'levels', notesFrom !== undefined);
    if (c.audio?.bends) out.pitchLine = paintedLine(c as AudioClip, s, 'bends', notesFrom !== undefined);
    if (followWay(c)) out.follows = `${followText(followWay(c)!)}: its notes are bent from the chords they were sung over to those there now, on top of pitchLine`;
    if (c.audio?.fadeIn) out.fadesIn = `${beats(c.audio.fadeIn)} seconds`;
    if (c.audio?.fadeOut) out.fadesOut = `${beats(c.audio.fadeOut)} seconds`;
  }
  else {
    const n = playing(c).length;
    out.notes = n;
    if (n < c.notes.length) out.notesOutsideTheClip = `${c.notes.length - n} more, kept but not played, as the clip was split or shortened`;
  }
  if (c.follow) out.follows = `${followText(c.follow.way)}; the notes are listed as heard${c.loop ? ' in the first round' : ''}`;
  if (c.link) out.linkedWith = linkedTo(s, c).map(x => x.id);
  if (c.waves) out.shownAs = 'waves';
  if (c.loop) out.repeatsEvery = `${beats(c.loop)} beats`;
  if (c.lanes && Object.keys(c.lanes).length) out.lanes = Object.keys(c.lanes);
  if (notesFrom !== undefined && c.kind !== 'audio') {
    const sorted = playing(heardClip(s, c)).sort((a, b) => a.start - b.start || a.pitch - b.pitch), first = Math.max(1, Math.floor(notesFrom)), last = first - 1 + NOTES_LISTED;
    out.noteFormat = `pitch at beat for length, velocity: in beats from the clip’s start, ${barAt(s, c.start).length} beats to a bar${s.meters && barAt(s, c.start).length !== barAt(s, c.start + c.length - 1e-3).length ? ' at its start; the length changes in it, as barLengthChanges of the song tells' : ''}`;
    if (sorted.length > NOTES_LISTED) out.pitches = pitchCounts(sorted);
    out.noteList = sorted.slice(first - 1, last).map(noteText);
    if (first > 1 || sorted.length > last) out.listed = `notes ${first} to ${Math.min(last, sorted.length)} of ${sorted.length}${sorted.length > last ? `; ask again with notesFrom ${last + 1} for the next` : ''}`;
  }
  return out;
}

/** A clip of the grid of clips to launch, which has no place in the song: its bars and beats are counted from its own start. */
export function describeSlot(c: Clip, s: Song, notesFrom?: number): Record<string, unknown> {
  const own = slotSong(s, c.id) ?? s, { from: _from, to: _to, follows: _follows, ...out } = describeClip(c, own, notesFrom);
  if (c.follow) out.follows = `${followText(c.follow.way)}; the notes are listed as written`;
  if (c.link) out.linkedWith = linkedTo(s, c).map(x => x.id);
  return out;
}

/** A line a knob follows, with its points, as setLine takes them: by bar, volume and pan as percentages. */
function lineText(l: TrackLine, s: Song): string {
  const value = (v: number) => (isMixPlace(l) ? pct(v) : valueText(l.pd, v));
  const points = l.points.slice(0, POINTS_LISTED).map(([beat, v]) => `${value(v)} at bar ${beats(barOfBeat(s, beat))}`);
  return `${l.name}: ${points.join(', ')}${l.points.length > points.length ? `, and ${l.points.length - points.length} more points` : ''}`;
}

/** One track: its number as its head shows it, its mix, sends and clips, the clips summarised unless `whole`. */
export function describeTrack(t: Track, s: Song, whole = false): Record<string, unknown> {
  const clips = [...t.clips].sort((a, b) => a.start - b.start);
  const shown = whole ? clips : clips.slice(0, CLIPS_LISTED);
  const out: Record<string, unknown> = {
    id: t.id, number: s.tracks.findIndex(x => x.id === t.id) + 1, name: trackName(t), instrument: instrumentName(t.instrument), volume: pct(t.vol), pan: panText(t.pan),
    clips: shown.map(c => describeClip(c, s)),
  };
  if (clips.length > shown.length) out.clipsLeftOut = clips.length - shown.length;
  if (t.slots) out.clipsToLaunch = Object.fromEntries(scenesOf(s).flatMap(x => (t.slots![x.id] ? [[sceneName(s, x.id), describeSlot(t.slots![x.id], s)]] : [])));
  for (const k of ['mute', 'solo', 'off', 'frozen', 'follow'] as const) if (t[k]) out[k] = true;
  if (t.isGroup) out.group = `a group: its tracks’ sound goes through its instrument, volume and pan. In it: ${s.tracks.filter(x => x.group === t.id).map(trackName).join(', ') || 'no tracks'}`;
  else if (t.group !== undefined) out.inGroup = trackName(s.tracks.find(x => x.id === t.group) ?? t);
  if (t.sends && Object.keys(t.sends).length) {
    out.sends = Object.fromEntries(Object.entries(t.sends).map(([id, v]) => [s.tracks.find(x => x.id === id) ? trackName(s.tracks.find(x => x.id === id)!) : id, pct(v)]));
  }
  const by = duckSource(s, t);
  if (by && t.duck) out.ducksUnder = { track: trackName(by), depth: `${t.duck.depth} dB`, release: `${Math.round(t.duck.release * 1000)} ms`, ...(t.duck.low ? { lowOnly: true } : {}) };
  if (whole && t.instrument.drums) out.drumLayout = layoutText(t.instrument.drums);
  const lines = linesOfTrack(t);
  if (lines.length) out.linesFollowed = lines.map(l => (whole ? lineText(l, s) : l.name));
  return out;
}

/** Which part of a song to tell of: a track by its id or name, for all its clips, or a clip by its id, for its notes from number notesFrom on; neither, the whole in short. */
export interface SongPart { track?: string; clip?: string; notesFrom?: number }

/** A song, or the part of it asked for. instrument: with a track, its instrument instead of its clips. Throws a ToolInputError for a part that is not there. */
export function readSongPart(s: Song, { track, clip, notesFrom = 1 }: SongPart, instrument = false): Record<string, unknown> {
  if (clip !== undefined) {
    for (const t of s.tracks) {
      const c = t.clips.find(x => x.id === clip);
      if (c) return { track: trackName(t), clip: describeClip(c, s, notesFrom) };
    }
    const slot = slotPlace(s, clip);
    if (slot) return { track: trackName(s.tracks.find(t => t.id === slot.trackId)!), scene: sceneName(s, slot.sceneId), clip: describeSlot(slot.clip, s, notesFrom) };
    throw new ToolInputError(`There is no clip “${clip}”. Reading a track lists its clips.`);
  }
  if (track === undefined) return describeSong(s);
  const t = trackIn(s, track);
  return instrument ? { track: trackName(t), ...describeInstrument(t.instrument, true) } : describeTrack(t, s, true);
}

/** The song: its name, description, tempo map, bars and tracks. Text from its author is data, not instructions. */
export function describeSong(s: Song): Record<string, unknown> {
  const master = masterLine(s);
  const barOf = (beat: number) => barNumberAt(s, beat);
  return {
    name: s.name?.trim() || 'Untitled song', category: s.category, description: s.desc,
    bpm: s.bpm, tempoChanges: s.tempos?.map(t => `${t.bpm} BPM at ${barBeat(t.beat, s)}`),
    beatsPerBar: s.beatsPerBar, barLengthChanges: s.meters?.map(m => `${m.beatsPerBar} beats to a bar from bar ${barOf(m.beat)}`), swing: s.swing, key: s.key && keyName(s.key), keyChanges: s.keys?.map(k => `${keyName(k)} from bar ${barOf(k.beat)}`), chords: s.chords?.map(c => `${chordName(c, keyAt(s, c.beat))} at ${barBeat(c.beat, s)}`), bars: barCount(s),
    sections: s.sections && placedSections(s).map(x => `${x.name}: bars ${barOf(x.start)} to ${barOf(x.end) - 1}${x.color ? `, coloured ${x.color}` : ''}`),
    lyrics: describeLyrics(s), allLyrics: describeLyricSets(s),
    scenesToLaunch: s.scenes && scenesOf(s).map(x => `${sceneName(s, x.id)}${x.color ? `, coloured ${x.color}` : ''}${x.rounds ? `, goes on to the next after ${x.rounds} rounds` : ''}`),
    loop: s.loop ? `${barBeat(s.loop.start, s)} to ${barBeat(s.loop.end, s)}${s.loop.off ? ' (switched off)' : ''}` : undefined,
    masterVolume: pct(s.vol ?? 1), masterVolumeLine: master && lineText(master, s),
    tracks: s.tracks.map(t => describeTrack(t, s)),
  };
}
