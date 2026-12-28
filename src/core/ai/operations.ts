// What the assistant's edit_song and edit_instrument operations do to a song: pure functions over the rules the app already has (addTrack,
// mixTrack, putClip, setSend, makeSub, setBypass…), each checking its own input and saying what it did in a line that names the track,
// clip or module. A call applies its operations in order to a copy, and passes the result through sanitizeSong, the gate of every song,
// before anything is used: one wrong operation and nothing changes. See decisions 4, 5 and 12 of docs/ai-plan.md, and decision 51.
import { barAt, barOfBeat, barsAfter, beatOfBar } from '../bars';
import { meterName } from '../meter';
import { putMeter, putMeterFor } from '../meterEdits';
import { FOLLOW_WAYS } from '../chordFollow';
import { CHORD_KINDS, chordRowText, CHORDS, parseChord } from '../chords';
import { clearChords, putTimedChords, type TimedChord } from '../chordTrack';
import { isAudioClip } from '../audioClips';
import { canFollow, followClips, followWay } from '../followClips';
import { freezeTrack, whyNotFreeze } from '../freeze';
import { blockOf, membersOf } from '../groups';
import { keepLinks } from '../clipLinks';
import { slotPlace } from '../launchGrid';
import { changeInSlot } from '../slotSong';
import { keyAt, keyName, MAX_KEYS, parseKey, SCALE_IDS, SCALES } from '../scales';
import { putKey, removeKey, setSongKey } from '../songKey';
import { heardClip, playsDrums } from '../songPlayback';
import { setBypass } from '../bypass';
import { tidyCategory } from '../categories';
import { CABLE_COLORS } from '../cableColors';
import { MAX_DESC, MAX_INSTRUMENT_NAME, withInfo } from '../instrumentInfo';
import { freshIds, makeModule, uid } from '../patch';
import { canDuckOthers, DUCK_DEPTH, DUCK_RELEASE, setDuck, usualDuck } from '../ducking';
import { canSendTo, isEffectTrack, setSend } from '../sends';
import {
  addedTrack, addTrack, colorTrack, duplicateTrack, makeClip, MAX_BPM, BAR_PARTS, MAX_BEATS_PER_BAR, MAX_MASTER_VOL, MAX_METERS, MAX_TRACK_VOL, MIN_BPM, mixTrack, moveTrack, putClip, removeClips, removeTrack,
  renameTrack, sanitizeSong, setMasterVol, setTempo, trackName, updateInstrument, swapInstrument, type Clip, type Note, type Song, type Track,
} from '../song';
import { renameSong } from '../songShare';
import { defOf, makeSub } from '../subpatch';
import { SubPath } from '../subPath';
import type { DrumLayout, ModType, ModuleState, Patch, PortDef } from '../types';
import { moduleLabel } from './songReader';
import { applyClipOp, CLIP_OPS, isClipOp, withLinesAlong } from './clipOps';
import { Fields, operationsOf } from './opFields';
import { applyGroupOp, GROUP_OPS, isGroupOp } from './groupOps';
import { applyLineOp } from './lineOps';
import type { Melody } from '../analysis/melody';
import type { DrumHit } from '../analysis/drumsHeard';
import type { MusicHeard } from '../analysis/musicHeard';
import type { Wave } from '../wavetable';
import type { LevelCourse } from '../silence';
import type { Hit } from '../onsets';
import { withStartLayout } from '../drumLayout';
import { applyDrumOp, DRUM_OPS, isDrumOp } from './drumOps';
import { applyMelodyOp } from './melodyOps';
import { applyPartOp, applyRebuildOp } from './heardOps';
import { applyHumanizeOp, applyNoteOp } from './noteOps';
import { knobIn, knobValue, moduleIn } from './patchParts';
import { applySampleOp, isSampleOp, SAMPLE_OPS, sampleIn, type FindSample } from './sampleOps';
import { ALSO_IN_GRID, applySceneOp, isSceneOp, SCENE_OPS } from './sceneOps';
import { applyLyricOp, isLyricOp, LYRIC_OPS } from './lyricOps';
import { shared } from '../shared';
import { applySectionOp, isSectionOp, SECTION_OPS } from './sectionOps';
import { applyTakeOp, isTakeOp, TAKE_OPS } from './takeOps';
import { applyWaveOp, isWaveOp, WAVE_OPS } from './waveOps';
import { ToolInputError, trackIn } from './toolInput';

/** One thing a call did, in the user's words, with what it names, so that the panel's Changes list can show it. */
export interface Change {
  text: string;
  /** The track it was done to. */
  track?: string;
  /** A module of that track's instrument, by its id at the rack's level or inside the sub-patch at `path`. */
  module?: string;
  path?: string[];
  /** A clip it made or changed. */
  clip?: string;
  /** The name its track went by just after, for the line over the work (core/ai/workGroups.ts). */
  on?: string;
}

/** What the operations need from outside the song: the instruments to add by name, and module types by name. */
export interface EditWorld {
  /** A saved or example instrument by name (case ignored), the user's own first unless example is true, without lines, or undefined. */
  instrument(name: string, example?: boolean): Patch | undefined;
  /** A module type by its type or name, or undefined. */
  moduleType(key: string): ModType | undefined;
  /** A sample of this browser by its id or name. */
  sample: FindSample;
  /** The melody analyze_sound found in a sample, by its id; without this, none is known. */
  melody?(id: string): Melody | undefined;
  /** The music analyze_sound heard in a sample, by its id; without this, none is known. */
  music?(id: string): MusicHeard | undefined;
  /** The drums analyze_sound found struck in a sample, by its id; without this, none are known. */
  drums?(id: string): readonly DrumHit[] | undefined;
  /** The level of a sample along the way, as analyze_sound found it, by its id; without this, none is known. */
  levels?(id: string): LevelCourse | undefined;
  /** The hits analyze_sound found in a sample, by its id; without this, none are known. */
  hits?(id: string): readonly Hit[] | undefined;
  /** What a sample is as a wavetable: a file of one, or the waves analyze_sound found in a recording. Without this, none are known. */
  waves?(id: string): Wave | undefined;
  /** The colours new tracks and cables take in turn. */
  trackPalette: readonly string[];
  cablePalette: readonly string[];
  /** The rows and pads that new drum kits start with, if the user has chosen any. */
  newDrums?: DrumLayout;
}

/** What a call did: the song after it, its changes, and the ids of what it made, for Claude to name them later. */
export interface EditResult { song: Song; changes: Change[]; made: Record<string, string> }

/** The most notes one operation may write, far beyond a clip played by hand: a limit to a runaway input. */
const MAX_NOTES = 4000;
/** The longest a song may be for Claude's places, in bars. */
const MAX_BAR = 10_000;

/** How many beats some bars are that start at a beat. */
const beatsOf = (s: Song, start: number, bars: number) => barsAfter(s, start, bars) - start;

/** The pitch of a note name such as C4, F#3 or Bb2 (C4 is 60), or of a number 0 to 127. */
export function pitchOf(x: unknown): number | undefined {
  if (typeof x === 'number') return Number.isInteger(x) && x >= 0 && x <= 127 ? x : undefined;
  if (typeof x !== 'string') return undefined;
  const m = /^\s*([A-Ga-g])([#♯b♭]?)(-?\d)\s*$/.exec(x);
  if (!m) return undefined;
  const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase() as 'c'];
  const p = (Number(m[3]) + 1) * 12 + base + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0);
  return p >= 0 && p <= 127 ? p : undefined;
}

/** Notes as Claude gives them: pitch, beat from the clip's start, length in beats, velocity as a percentage (80 if left out). */
function notesOf(list: unknown[], where: string): Note[] {
  if (list.length > MAX_NOTES) throw new ToolInputError(`${where}: at most ${MAX_NOTES} notes at a time.`);
  return list.map((n, i) => {
    const f = new Fields((n && typeof n === 'object' && !Array.isArray(n) ? n : {}) as Record<string, unknown>, `${where}, note ${i + 1}`);
    const raw = f.raw('pitch'), pitch = pitchOf(raw);
    if (pitch === undefined) throw new ToolInputError(`${where}, note ${i + 1}: “${String(raw)}” is not a pitch; give one as C4, F#3, Bb2 or 0 to 127.`);
    const note: Note = { pitch, start: f.num('beat', -1000, 1_000_000), length: f.num('length', 1 / 64, 10_000), vel: (f.optNum('velocity', 1, 100) ?? 80) / 100 };
    f.done();
    return note;
  });
}

/** Chords as Claude gives them: a name, for one bar, or {chord, bars}. */
function chordsOf(list: unknown[]): TimedChord[] {
  return list.map((c, i) => {
    const where = `setChords, chord ${i + 1}`;
    const f = new Fields((c && typeof c === 'object' && !Array.isArray(c) ? c : { chord: c }) as Record<string, unknown>, where);
    const name = f.str('chord').trim(), chord = parseChord(name), bars = f.optNum('bars', 1 / 16, 1000) ?? 1;
    if (!chord) {
      throw new ToolInputError(`${where}: “${name}” is not a chord. Write a note (C, F#, Bb) and one of: nothing for major, ${CHORD_KINDS.map(k => CHORDS[k].suffix.replace('♭', 'b')).filter(Boolean).join(', ')}; a lowest note after a slash, as C/E; N.C. for no chord.`);
    }
    f.done();
    return { chord, bars };
  });
}

/** The clip with this id, and its track. */
function clipIn(s: Song, id: string): { track: Track; clip: Clip } {
  for (const track of s.tracks) {
    const clip = track.clips.find(c => c.id === id);
    if (clip) return { track, clip };
  }
  throw new ToolInputError(`There is no clip “${id}”. read_song with a track lists its clips.`);
}

/** Why a clip cannot follow the chords, for Claude to put right. */
function whyNot(s: Song, t: Track, c: Clip): string {
  if (c.kind !== 'audio' && playsDrums(t.instrument)) return `${quote(t)} plays drums, which do not follow chords.`;
  return `The song has no chords where the clip ${c.id} is: set them with setChords first. The notes are taken as written over the chords there at that moment.`;
}

/** “Bass”, as tracks are named in a change. */
const quote = (t: Track) => `“${trackName(t)}”`;

/** The track, if it plays clips of its own: a group and an effect track play only what other tracks send them. */
function playing(t: Track): Track {
  if (t.isGroup) throw new ToolInputError(`${quote(t)} is a group, which plays the sound of its tracks and has no clips of its own. Name one of its tracks.`);
  return t;
}

/** The clips of notes an operation is for: one it names, or all of a track. */
function noteClipsIn(s: Song, op: string, f: Fields): { track: Track; clips: Clip[]; one?: string } {
  if (f.has('track') === f.has('clip')) throw new ToolInputError(`${op} needs either a clip, or a track for all its clips.`);
  if (!f.has('clip')) { const track = trackIn(s, f.str('track')); return { track, clips: track.clips.filter(c => c.kind === 'notes') }; }
  const { track, clip } = clipIn(s, f.str('clip'));
  if (clip.kind === 'audio') throw new ToolInputError('That clip is an audio recording, which has no notes.');
  return { track, clips: [clip], one: clip.id };
}

/** Applies edit_song's operations in order. */
export function editSong(song: Song, ops: unknown, w: EditWorld): EditResult {
  let s = song;
  const changes: Change[] = [], made: Record<string, string> = {};
  let last = s;
  /** Has linked clips follow what the last operation did to one of them, before the next reads them. */
  const linksKept = () => { last = s = keepLinks(last, s); };
  for (const { op, f, given } of operationsOf(ops)) {
    linksKept();
    const track = (k = 'track') => trackIn(s, f.str(k));
    if (isSceneOp(op)) {
      const { song: after, made: ids, ...change } = applySceneOp(s, op, f, list => notesOf(list, op), n => beatsOf(s, 0, n));
      s = after;
      Object.assign(made, ids);
      changes.push(change);
      f.done();
      continue;
    }
    // A clip of the grid is changed in a song of its own
    const id = f.has('clip') ? String(f.raw('clip')) : '', slot = slotPlace(s, id);
    if (slot) {
      if (!ALSO_IN_GRID.includes(op)) throw new ToolInputError(`${op} is for clips on the timeline, and ${id} is in the grid. For those there: ${ALSO_IN_GRID.join(', ')} and putInScene.`);
      if (op === 'moveClip' && (f.has('bar') || f.has('track'))) throw new ToolInputError('A clip of the grid has no bar: moveClip only takes its new length in bars. To copy it to another scene or track use putInScene.');
      s = changeInSlot(s, id, own => {
        const done = editSong(own, [given], w);
        changes.push(...done.changes);
        return done.song;
      });
      continue;
    }
    if (isLyricOp(op)) {
      const { song: after, text } = applyLyricOp(s, op, f);
      s = after;
      changes.push({ text });
      f.done();
      continue;
    }
    if (isSectionOp(op)) {
      const { song: after, text } = applySectionOp(s, op, f);
      s = after;
      changes.push({ text });
      f.done();
      continue;
    }
    if (isGroupOp(op)) {
      const { song: after, text, track: on, made: group } = applyGroupOp(s, op, f, w.trackPalette);
      s = after;
      if (group) made[trackName(group)] = group.id;
      changes.push({ text, ...(on ? { track: on } : {}) });
      f.done();
      continue;
    }
    if (isDrumOp(op)) {
      const { song: after, ...change } = applyDrumOp(s, f, pitchOf);
      s = after;
      changes.push(change);
      f.done();
      continue;
    }
    if (isTakeOp(op)) {
      const { song: after, ...change } = applyTakeOp(s, op, f, id => clipIn(s, id));
      s = after;
      changes.push(change);
      f.done();
      continue;
    }
    if (isClipOp(op)) {
      const at = clipIn(s, f.str('clip')), done = applyClipOp(s, op, at, f, { hits: id => w.hits?.(id), melody: id => w.melody?.(id), levels: id => w.levels?.(id), music: id => w.music?.(id) });
      s = done.song;
      done.made.forEach((id, i) => { made[op === 'copyClip' ? `copy ${i + 1} of ${at.clip.id}` : `part ${i + 2} of ${at.clip.id}`] = id; });
      changes.push({ text: done.text, track: at.track.id, clip: at.clip.id });
      f.done();
      continue;
    }
    switch (op) {
      case 'addTrack': {
        const name = f.optStr('instrument'), own = f.optStr('name');
        const p = name === undefined || name.trim().toLowerCase() === 'empty' ? { modules: [], cables: [] } : w.instrument(name, f.optBool('example'));
        if (!p) throw new ToolInputError(`There is no instrument “${name}”. list_saved gives the examples and the instruments saved.`);
        s = addTrack(s, withStartLayout(p, w.newDrums), w.trackPalette);
        let t = s.tracks[s.tracks.length - 1];
        if (own) { s = renameTrack(s, t.id, own); t = s.tracks[s.tracks.length - 1]; }
        made[trackName(t)] = t.id;
        changes.push({ text: `Added the track ${quote(t)}`, track: t.id });
        break;
      }
      case 'removeTrack': {
        const t = track();
        const inIt = membersOf(s, t.id).length;
        if (s.tracks.length === blockOf(s, t.id).length) throw new ToolInputError('A song always has a track: add another before removing this one, or change its instrument.');
        s = removeTrack(s, t.id, w.trackPalette);
        changes.push({ text: t.isGroup ? `Removed the group ${quote(t)}${inIt ? ` with its ${inIt === 1 ? 'track' : `${inIt} tracks`}` : ''}` : `Removed the track ${quote(t)}` });
        break;
      }
      case 'renameTrack': {
        const t = track(), name = f.str('name').slice(0, MAX_INSTRUMENT_NAME);
        s = renameTrack(s, t.id, name);
        changes.push({ text: name.trim() ? `Renamed ${quote(t)} to “${name.trim()}”` : `Gave ${quote(t)} its instrument’s name`, track: t.id });
        break;
      }
      case 'moveTrack': {
        const t = track(), to = f.num('position', 1, s.tracks.length);
        s = moveTrack(s, t.id, Math.round(to) - 1);
        changes.push({ text: `Moved ${quote(t)} to place ${Math.round(to)}`, track: t.id });
        break;
      }
      case 'duplicateTrack': {
        const t = track();
        const before = s;
        s = duplicateTrack(s, t.id);
        const copy = addedTrack(before, s)!;
        made[`copy of ${trackName(t)}`] = copy.id;
        changes.push({ text: `Duplicated ${quote(t)}`, track: copy.id });
        break;
      }
      case 'colorTrack': {
        const t = track(), color = f.str('color');
        if (!/^#[0-9a-f]{6}$/i.test(color)) throw new ToolInputError('“color” must be a colour as #rrggbb.');
        s = colorTrack(s, t.id, color.toLowerCase());
        changes.push({ text: `Coloured ${quote(t)}`, track: t.id });
        break;
      }
      case 'setInstrument': {
        const t = track(), name = f.str('instrument'), p = w.instrument(name, f.optBool('example'));
        if (!p) throw new ToolInputError(`There is no instrument “${name}”. list_saved gives the examples and the instruments saved.`);
        s = swapInstrument(s, t.id, freshIds(p), w.newDrums);
        changes.push({ text: `Gave ${quote(t)} the instrument “${name}”`, track: t.id });
        break;
      }
      case 'mix': {
        const t = track(), vol = f.optNum('volume', 0, MAX_TRACK_VOL * 100), pan = f.optNum('pan', -100, 100);
        const mute = f.optBool('mute'), solo = f.optBool('solo'), off = f.optBool('off');
        s = mixTrack(s, t.id, {
          ...(vol !== undefined ? { vol: vol / 100 } : {}), ...(pan !== undefined ? { pan: pan / 100 } : {}),
          ...(mute !== undefined ? { mute } : {}), ...(solo !== undefined ? { solo } : {}), ...(off !== undefined ? { off } : {}),
        });
        const said = [vol !== undefined && `volume ${Math.round(vol)}%`, pan !== undefined && `pan ${Math.round(pan)}`, mute !== undefined && (mute ? 'muted' : 'unmuted'),
          solo !== undefined && (solo ? 'soloed' : 'not soloed'), off !== undefined && (off ? 'switched off' : 'switched on')].filter(Boolean);
        if (!said.length) throw new ToolInputError('mix needs at least one of volume, pan, mute, solo, off.');
        changes.push({ text: `Set ${quote(t)}: ${said.join(', ')}`, track: t.id });
        break;
      }
      case 'send': {
        const t = track(), to = track('to'), amount = f.num('amount', 0, 100);
        if (!isEffectTrack(to)) throw new ToolInputError(`${quote(to)} is not an effect track: an effect track’s instrument holds a RETURN module.`);
        if (to.id === t.id) throw new ToolInputError('A track cannot send to itself.');
        if (!canSendTo(t, to)) throw new ToolInputError(`${quote(to)} is in a group, and a group can only send to effect tracks outside groups. Take it out with setGroup first.`);
        s = setSend(s, t.id, to.id, amount / 100);
        changes.push({ text: `Sent ${Math.round(amount)}% of ${quote(t)} to ${quote(to)}`, track: t.id });
        break;
      }
      case 'duck': {
        const t = track(), under = f.str('under');
        if (under.trim().toLowerCase() === 'none') {
          s = setDuck(s, t.id, undefined);
          changes.push({ text: `Stopped the ducking of ${quote(t)}`, track: t.id });
          break;
        }
        const by = track('under'), usual = usualDuck(by), was = t.duck?.by === by.id ? t.duck : usual;
        if (by.id === t.id) throw new ToolInputError('A track cannot duck under itself.');
        if (!canDuckOthers(by)) throw new ToolInputError(`${quote(by)} is ${by.isGroup ? 'a group' : 'an effect track'}: a track can only duck under one that plays by itself, such as the drums.`);
        const depth = f.optNum('depth', DUCK_DEPTH.min, DUCK_DEPTH.max) ?? was.depth, release = f.optNum('release', DUCK_RELEASE.min * 1000, DUCK_RELEASE.max * 1000);
        s = setDuck(s, t.id, { by: by.id, depth, release: release === undefined ? was.release : release / 1000, low: f.optBool('lowOnly') ?? was.low });
        changes.push({ text: `Made ${quote(t)} duck by ${depth} dB under ${quote(by)}`, track: t.id });
        break;
      }
      case 'tempo': {
        const bpm = f.num('bpm', MIN_BPM, MAX_BPM);
        s = setTempo(s, Math.round(bpm * 100) / 100);
        changes.push({ text: `Set the tempo to ${s.bpm} BPM` });
        break;
      }
      case 'barLength': {
        const beats = f.num('beats', 1, MAX_BEATS_PER_BAR), bar = f.has('bar') ? f.whole('bar', 1, MAX_BAR) : 1, bars = f.has('bars') ? f.whole('bars', 1, MAX_BAR) : undefined;
        if (beats * BAR_PARTS % 1) throw new ToolInputError('“beats” counts quarter notes, to a quarter of one: 3.5 for 7/8, 4 for 4/4.');
        const at = beatOfBar(s, bar);
        s = bars ? putMeterFor(s, at, beats, bars) : putMeter(s, at, beats);
        if ((s.meters?.length ?? 0) >= MAX_METERS) throw new ToolInputError(`A song can have ${MAX_METERS} changes of the bar length.`);
        changes.push({ text: `Set ${bars ? (bars === 1 ? `bar ${bar}` : `${bars} bars from bar ${bar} on`) : bar > 1 ? `the bars from bar ${bar} on` : 'the bars'} to ${meterName(barAt(s, at).length)}` });
        break;
      }
      case 'masterVolume': {
        const v = f.num('volume', 0, MAX_MASTER_VOL * 100);
        s = setMasterVol(s, v / 100);
        changes.push({ text: `Set the master volume to ${Math.round(v)}%` });
        break;
      }
      case 'songInfo': {
        const name = f.optStr('name'), desc = f.optStr('description'), category = f.optStr('category');
        if (name === undefined && desc === undefined && category === undefined) throw new ToolInputError('songInfo needs a name, description or category.');
        if (name !== undefined) s = renameSong(s, name);
        s = { ...s, ...(desc !== undefined ? { desc: desc.slice(0, MAX_DESC) } : {}),
          ...(category !== undefined ? { category: category.slice(0, MAX_INSTRUMENT_NAME) } : {}) };
        changes.push({ text: name !== undefined ? `Named the song “${name}”` : 'Changed the song’s description' });
        break;
      }
      case 'addMelody': {
        const t = playing(track()), sample = sampleIn(w.sample, f.str('sample')), done = applyMelodyOp(s, t, f, sample, w.melody?.(sample.id));
        s = done.song;
        made[`clip at ${done.bar} on ${trackName(t)}`] = done.clip;
        changes.push({ text: done.text, track: t.id, clip: done.clip });
        break;
      }
      case 'addPart': {
        const t = playing(track()), from = clipIn(s, f.str('clip')), done = applyPartOp(s, from.clip, t, f, w);
        s = done.song;
        made[`${f.str('part')} on ${trackName(t)}`] = done.clip;
        changes.push({ text: done.text, track: t.id, clip: done.clip });
        break;
      }
      case 'rebuild': {
        const from = clipIn(s, f.str('clip')), done = applyRebuildOp(s, from.clip, f, w);
        s = done.song;
        for (const t of done.tracks) made[t.name] = t.id;
        made.group = done.group;
        changes.push({ text: done.text, track: done.group });
        break;
      }
      case 'addClip': {
        const t = playing(track()), at = f.num('bar', 1, MAX_BAR), bars = f.optNum('bars', 1 / 16, 1000) ?? 1;
        const notes = f.has('notes') ? notesOf(f.list('notes'), 'addClip') : [];
        const every = f.optNum('repeatEvery', 1 / 16, 1000);
        const start = beatOfBar(s, at), clip: Clip = { ...makeClip(start, beatsOf(s, start, bars), notes), ...(every ? { loop: beatsOf(s, start, every) } : {}) };
        s = putClip(s, t.id, clip);
        made[`clip at ${at} on ${trackName(t)}`] = clip.id;
        changes.push({ text: `Added a clip${notes.length ? ` of ${notes.length} notes` : ''} to ${quote(t)} at bar ${at}`, track: t.id, clip: clip.id });
        break;
      }
      case 'removeClip': {
        const { track: t, clip } = clipIn(s, f.str('clip'));
        s = removeClips(s, [clip.id]);
        changes.push({ text: `Removed a clip from ${quote(t)}`, track: t.id });
        break;
      }
      case 'moveClip': {
        const { track: from, clip } = clipIn(s, f.str('clip'));
        const to = f.has('track') ? playing(track()) : from, at = f.optNum('bar', 1, MAX_BAR), bars = f.optNum('bars', 1 / 16, 1000);
        if (at === undefined && bars === undefined && to === from) throw new ToolInputError('moveClip needs a bar, bars or a track.');
        const start = at !== undefined ? beatOfBar(s, at) : clip.start;
        s = withLinesAlong(s, putClip(s, to.id, { ...clip, start }), f);
        if (bars !== undefined) s = putClip(s, to.id, { ...clip, start, length: beatsOf(s, start, bars) });
        changes.push({ text: `${bars !== undefined && at === undefined && to === from ? 'Resized' : 'Moved'} a clip on ${quote(to)}`, track: to.id, clip: clip.id });
        break;
      }
      case 'setNotes':
      case 'addNotes': {
        const { track: t, clip } = clipIn(s, f.str('clip'));
        if (clip.kind === 'audio') throw new ToolInputError('That clip is an audio recording, which has no notes.');
        const notes = notesOf(f.list('notes'), op);
        const heard = heardClip(s, clip);
        s = putClip(s, t.id, { ...heard, notes: op === 'setNotes' ? notes : [...heard.notes, ...notes] });
        changes.push({ text: op === 'setNotes' ? `Wrote ${notes.length} notes in a clip on ${quote(t)}` : `Added ${notes.length} notes to a clip on ${quote(t)}`, track: t.id, clip: clip.id });
        break;
      }
      case 'changeNotes': {
        const { track: t, clips, one } = noteClipsIn(s, op, f), done = applyNoteOp(s, t, clips, f, pitchOf);
        s = done.song;
        changes.push({ text: `${done.removed ? 'Removed' : 'Changed'} ${done.count === 1 ? 'a note' : `${done.count} notes`} on ${quote(t)}`, track: t.id, ...(one ? { clip: one } : {}) });
        break;
      }
      case 'humanize': {
        const { track: t, clips, one } = noteClipsIn(s, op, f), done = applyHumanizeOp(s, t, clips, f, pitchOf);
        s = done.song;
        changes.push({ text: `Humanized ${done.count === 1 ? 'a note' : `${done.count} notes`} on ${quote(t)}${done.wroteOut ? ', each repeat in its own way' : ''}`, track: t.id, ...(one ? { clip: one } : {}) });
        break;
      }
      case 'freeze': {
        const t = track(), on = f.optBool('on') ?? true, why = on ? whyNotFreeze(t) : null;
        if (why) throw new ToolInputError(`${quote(t)}: ${why}`);
        s = freezeTrack(s, t.id, on);
        changes.push({ text: `${on ? 'Froze' : 'Unfroze'} ${quote(t)}`, track: t.id });
        break;
      }
      case 'setKey': {
        const name = f.str('key'), key = parseKey(name);
        if (!key && name.trim().toLowerCase() !== 'none') {
          throw new ToolInputError(`“${name}” is not a key. Write a note and a scale, as “Bb major”, or “none”. The scales: ${SCALE_IDS.map(id => SCALES[id].label.toLowerCase()).join(', ')}.`);
        }
        const bar = f.has('bar') ? f.whole('bar', 1, MAX_BAR) : 1, at = beatOfBar(s, bar), from = at ? ` from bar ${bar} on` : '';
        if (at && !key && !s.keys?.some(k => k.beat === at)) throw new ToolInputError(`The key does not change at bar ${bar}.`);
        s = at ? (key ? putKey(s, at, key) : removeKey(s, at)) : setSongKey(s, key);
        if ((s.keys?.length ?? 0) >= MAX_KEYS) throw new ToolInputError(`A song can have ${MAX_KEYS} changes of key.`);
        changes.push({ text: key ? `Set the key${from} to ${keyName(key)}` : at ? `Removed the change of key at bar ${bar}` : 'Took the key away' });
        break;
      }
      case 'setChords': {
        const from = beatOfBar(s, f.optNum('bar', 1, MAX_BAR) ?? 1), chords = chordsOf(f.list('chords')), toEnd = f.optBool('toEnd') ?? false;
        s = chords.length ? putTimedChords(s, from, chords, toEnd) : clearChords(s, from);
        const at = from ? ` from bar ${Math.round(barOfBeat(s, from) * 1000) / 1000}` : '';
        changes.push({ text: chords.length ? `Set the chords${at}: ${chordRowText(chords.map(c => c.chord), keyAt(s, from))}${toEnd ? ', to the end of the song' : ''}` : `Removed the chords${at}` });
        break;
      }
      case 'followChords': {
        const way = f.str('way');
        if (way !== 'shape' && way !== 'near' && way !== 'off') throw new ToolInputError('“way” must be shape, near or off.');
        if (f.has('track') === f.has('clips')) throw new ToolInputError('followChords needs either a track, for all its clips, or clips.');
        const named = f.has('clips') ? f.strings('clips').map(id => clipIn(s, id)) : undefined, t = named ? undefined : track();
        const picked = (named ?? t!.clips.map(clip => ({ track: t!, clip }))).filter(({ track: on, clip }) => {
          const able = way === 'off' ? !!followWay(clip) : !!followWay(clip) || canFollow(s, on, clip);
          if (able || !named || way === 'off') return able;
          throw new ToolInputError(whyNot(s, on, clip));
        });
        if (!picked.length && way !== 'off') throw new ToolInputError(t?.clips.length ? whyNot(s, t, t.clips[0]) : 'There are no clips to follow the chords.');
        const heard = (id: string) => w.melody?.(id);
        if (way !== 'off') for (const { clip: c } of picked) {
          if (!isAudioClip(c) || followWay(c)) continue;
          if (!heard(c.audio.sample)) throw new ToolInputError(`No melody of the sample ${c.audio.sample} is known, which the recording ${c.id} needs to follow the chords: call analyze_sound with it first. If it tells of no melody, it cannot follow: name the other clips.`);
          if (!followWay(followClips(s, [c.id], way, heard).tracks.flatMap(x => x.clips).find(x => x.id === c.id)!)) throw new ToolInputError(`The recording ${c.id} has no notes that are sure over a chord, so it cannot follow.`);
        }
        s = followClips(s, picked.map(p => p.clip.id), way === 'off' ? null : way, heard);
        const count = picked.length === 1 ? 'a clip' : `${picked.length} clips`, on = new Set(picked.map(p => p.track));
        const where = on.size === 1 ? ` on ${quote(picked[0].track)}` : '';
        changes.push({
          text: way === 'off' ? `Stopped ${count}${where} following the chords` : `Made ${count}${where} follow the chords (${FOLLOW_WAYS[way]})`,
          ...(on.size === 1 ? { track: picked[0].track.id } : {}), ...(picked.length === 1 ? { clip: picked[0].clip.id } : {}),
        });
        break;
      }
      case 'setLine': {
        const { song: after, change } = applyLineOp(s, f);
        s = after;
        changes.push(change);
        break;
      }
      default: throw new ToolInputError(`There is no song operation “${op}”. They are: ${SONG_OPS.join(', ')}.`);
    }
    f.done();
  }
  linksKept();
  return { song: gate(song, s), changes, made };
}

/** The names of edit_song's operations. */
export const SONG_OPS = ['addTrack', 'removeTrack', 'renameTrack', 'moveTrack', 'duplicateTrack', 'colorTrack', 'setInstrument', 'mix', 'send', 'duck', 'tempo', 'barLength',
  'masterVolume', 'songInfo', 'addClip', 'addMelody', 'addPart', 'rebuild', 'removeClip', 'moveClip', 'setNotes', 'addNotes', 'changeNotes', 'humanize', 'freeze', 'setKey', 'setChords', 'followChords', 'setLine', ...CLIP_OPS, ...SCENE_OPS, ...SECTION_OPS, ...LYRIC_OPS, ...GROUP_OPS, ...DRUM_OPS, ...TAKE_OPS] as const;

/** The names of edit_instrument's operations. */
export const INSTRUMENT_OPS = ['addModule', 'removeModule', 'setKnob', 'bypass', 'connect', 'disconnect', 'makeSubPatch', 'instrumentInfo', ...SAMPLE_OPS, ...WAVE_OPS] as const;

/** The song through its gate, which makes all of it anew: what the operations left alone stays that of the song before. A song the gate refuses is an error, never used. */
function gate(before: Song, s: Song): Song {
  const out = sanitizeSong(s);
  if (!out) throw new ToolInputError('The song would not be valid after these operations; nothing was changed.');
  return shared(before, out);
}

/** A jack as "module.port", the port by id or label (case ignored), among the module's outputs or inputs. */
function jackIn(p: Patch, key: string, side: 'outputs' | 'inputs'): { m: ModuleState; port: PortDef } {
  const dot = key.lastIndexOf('.');
  if (dot < 1) throw new ToolInputError(`“${key}” must be a jack as module.port, such as vco1.saw.`);
  const m = moduleIn(p, key.slice(0, dot)), want = key.slice(dot + 1).toLowerCase(), ports = defOf(m)[side];
  const port = ports.find(x => x.id.toLowerCase() === want) ?? ports.find(x => x.label.toLowerCase() === want);
  if (!port) throw new ToolInputError(`${moduleLabel(m)} (${m.id}) has no ${side === 'outputs' ? 'output' : 'input'} “${key.slice(dot + 1)}”. Its ${side}: ${ports.map(x => `${x.id} (${x.label})`).join(', ') || 'none'}.`);
  return { m, port };
}

/** An id Claude may give a new module so that later operations can name it: short letters, digits, - and _. */
const OWN_ID = /^[A-Za-z][\w-]{0,23}$/;

/** Applies edit_instrument's operations in order, to one track's instrument, at the rack's level or inside a sub-patch. */
export function editInstrument(song: Song, trackKey: string, pathIds: readonly string[], ops: unknown, w: EditWorld): EditResult {
  const t0 = trackIn(song, trackKey);
  let path = SubPath.ROOT;
  for (const id of pathIds) {
    const level = path.in(t0.instrument)!, m = level.modules.find(x => x.id === id);
    if (!m?.sub) throw new ToolInputError(`“${id}” is not a sub-patch here. The modules: ${level.modules.map(x => `${moduleLabel(x)} (${x.id})`).join(', ')}.`);
    path = path.child(id);
  }
  let root = t0.instrument;
  const changes: Change[] = [], made: Record<string, string> = {}, at = path.isRoot ? {} : { path: [...path.ids] };
  const where = `${quote(t0)}${path.isRoot ? '' : ` (inside ${path.names(t0.instrument).join(' › ')})`}`;
  const change = (fn: (p: Patch) => Patch) => { root = path.update(root, fn); };
  const here = () => path.in(root)!;

  for (const { op, f } of operationsOf(ops)) {
    if (isSampleOp(op) || isWaveOp(op)) {
      const done = isWaveOp(op) ? applyWaveOp(here(), f, w) : applySampleOp(here(), op, f, w.sample, pitchOf);
      f.done();
      change(() => done.patch);
      changes.push({ text: `${done.text} in ${where}`, track: t0.id, module: done.module, ...at });
      continue;
    }
    switch (op) {
      case 'addModule': {
        const key = f.str('type'), type = w.moduleType(key);
        if (!type) throw new ToolInputError(`There is no module type “${key}”. read_docs lists the modules.`);
        const own = f.optStr('id');
        if (own !== undefined && (!OWN_ID.test(own) || here().modules.some(m => m.id === own))) {
          throw new ToolInputError(`“${own}” cannot be the new module’s id: give a short one of letters, digits, - and _, not used here, or none.`);
        }
        const m = makeModule(type, own ?? uid(type));
        change(p => ({ ...p, modules: [...p.modules, m] }));
        const knobs = f.object('knobs');
        if (knobs) for (const [k, v] of Object.entries(knobs)) setKnob(m.id, k, v);
        made[own ?? `${defOf(m).name} added`] = m.id;
        changes.push({ text: `Added ${defOf(m).name} to ${where}`, track: t0.id, module: m.id, ...at });
        break;
      }
      case 'removeModule': {
        const m = moduleIn(here(), f.str('module'));
        change(p => ({ ...p, modules: p.modules.filter(x => x !== m), cables: p.cables.filter(c => c.from.m !== m.id && c.to.m !== m.id) }));
        changes.push({ text: `Removed ${moduleLabel(m)} from ${where}`, track: t0.id, ...at });
        break;
      }
      case 'setKnob': {
        // The value is checked against the knob's own range
        const id = f.str('module'), label = setKnob(id, f.str('knob'), f.raw('value'));
        changes.push({ text: `Set ${label} on ${moduleLabel(moduleIn(here(), id))} in ${where}`, track: t0.id, module: id, ...at });
        break;
      }
      case 'bypass': {
        const m = moduleIn(here(), f.str('module')), on = f.optBool('on') ?? true;
        change(p => setBypass(p, [m.id], on));
        changes.push({ text: `${on ? 'Bypassed' : 'Brought back'} ${moduleLabel(m)} in ${where}`, track: t0.id, module: m.id, ...at });
        break;
      }
      case 'connect': {
        const from = jackIn(here(), f.str('from'), 'outputs'), to = jackIn(here(), f.str('to'), 'inputs');
        const p = here();
        if (p.cables.some(c => c.from.m === from.m.id && c.from.p === from.port.id && c.to.m === to.m.id && c.to.p === to.port.id)) {
          throw new ToolInputError(`${from.m.id}.${from.port.id} is already connected to ${to.m.id}.${to.port.id}.`);
        }
        const palette = w.cablePalette.length ? w.cablePalette : CABLE_COLORS;
        change(q => ({ ...q, cables: [...q.cables, { id: uid('c'), from: { m: from.m.id, p: from.port.id }, to: { m: to.m.id, p: to.port.id }, color: palette[q.cables.length % palette.length] }] }));
        changes.push({ text: `Connected ${moduleLabel(from.m)} ${from.port.label} to ${moduleLabel(to.m)} ${to.port.label} in ${where}`, track: t0.id, module: to.m.id, ...at });
        break;
      }
      case 'disconnect': {
        const p = here(), from = f.has('from') ? jackIn(p, f.str('from'), 'outputs') : undefined;
        const to = f.has('to') ? jackIn(p, f.str('to'), 'inputs') : undefined;
        if (!from && !to) throw new ToolInputError('disconnect needs from, to, or both.');
        const hit = (c: Patch['cables'][number]) => (!from || (c.from.m === from.m.id && c.from.p === from.port.id)) && (!to || (c.to.m === to.m.id && c.to.p === to.port.id));
        const n = p.cables.filter(hit).length;
        if (!n) throw new ToolInputError('No cable is connected there.');
        change(q => ({ ...q, cables: q.cables.filter(c => !hit(c)) }));
        changes.push({ text: `Removed ${n === 1 ? 'a cable' : `${n} cables`} in ${where}`, track: t0.id, module: (from ?? to)!.m.id, ...at });
        break;
      }
      case 'makeSubPatch': {
        const ids = f.strings('modules'), name = f.str('name').slice(0, MAX_INSTRUMENT_NAME), own = f.optStr('id');
        if (!ids.length) throw new ToolInputError('makeSubPatch needs the modules to put inside.');
        ids.forEach(id => moduleIn(here(), id));
        if (own !== undefined && (!OWN_ID.test(own) || here().modules.some(m => m.id === own))) throw new ToolInputError(`“${own}” cannot be the sub-patch’s id.`);
        const id = own ?? uid('sub');
        change(p => makeSub(p, ids, name, id));
        made[name] = id;
        changes.push({ text: `Put ${ids.length} modules into the sub-patch “${name}” in ${where}`, track: t0.id, module: id, ...at });
        break;
      }
      case 'instrumentInfo': {
        const name = f.optStr('name'), desc = f.optStr('description'), category = f.optStr('category');
        if (name === undefined && desc === undefined && category === undefined) throw new ToolInputError('instrumentInfo needs a name, description or category.');
        if (category !== undefined && category.trim() && !tidyCategory(category)) throw new ToolInputError(`“${category}” is not a category of instruments.`);
        root = withInfo(root, { name, desc, category });
        changes.push({ text: name !== undefined ? `Named the instrument of ${quote(t0)} “${name}”` : `Changed the description of ${quote(t0)}’s instrument`, track: t0.id });
        break;
      }
      default: throw new ToolInputError(`There is no instrument operation “${op}”. They are: ${INSTRUMENT_OPS.join(', ')}.`);
    }
    f.done();
  }
  return { song: gate(song, updateInstrument(song, t0.id, () => root)), changes, made };

  /** Sets a knob by id or label to a value in its own range; returns its label. */
  function setKnob(moduleId: string, knob: string, v: unknown): string {
    const m = moduleIn(here(), moduleId), p = knobIn(m, knob), value = knobValue(m, p, v);
    change(q => ({ ...q, modules: q.modules.map(x => (x.id === m.id ? { ...x, params: { ...x.params, [p.id]: value } } : x)) }));
    return p.label || p.id;
  }
}
