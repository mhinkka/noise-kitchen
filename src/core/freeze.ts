// Frozen tracks: the instrument of one plays as a recording of itself, which costs almost nothing, until something it depends on changes. Pure
// rules: which tracks can be frozen, what is recorded, and the key that says whether a recording still is what the instrument would play.
// Volume, pan, sends, mute and recordings on the track are not in it: those work on a frozen track as on any other. See decision 100.
import { enginePatch } from './bypass';
import { unlinked } from './clipLinks';
import { withoutLook } from './clipLook';
import type { Lanes } from './lanes';
import { samplesOf } from './multi';
import { isEffectTrack } from './sends';
import { followsSong, lastBarEnd, updateTrack, type Clip, type Song, type Track } from './song';
import { secondsBetween } from './songTime';
import type { ModuleState, Patch } from './types';

/** How long what rings on after the song is recorded, in seconds; silence at its end is cut off. */
export const FROZEN_TAIL = 10;
/** The longest song whose tracks can be frozen, in seconds, as a recording is kept in memory. */
export const MOST_FROZEN = 15 * 60;

/** Modules that play what cannot be recorded ahead: a microphone, and what the user looped by hand. */
const LIVE: Readonly<Record<string, string>> = { input: 'INPUT, which plays what comes in now', looper: 'LOOPER, which plays what you record into it' };

/** Why what a track plays cannot be recorded ahead, or null if it can. act: what the user wants to do with it; done: the same, of what it was done to. */
function whyNot(t: Track, act: string, done: string): string | null {
  if (t.isGroup) return `A group plays the sound of its tracks. ${act[0].toUpperCase()}${act.slice(1)} those instead.`;
  if (isEffectTrack(t)) return `An effect track plays what other tracks send to it, so it cannot be ${done}.`;
  if (!followsSong(t)) return `This track keeps its own tempo. Switch on Follow to ${act} it.`;
  const live = enginePatch(t.instrument).modules.find(m => LIVE[m.type]);
  return live ? `This instrument has ${LIVE[live.type]}, so it cannot be ${done}.` : null;
}

/** Why a track cannot be frozen, for the user, or null if it can. */
export const whyNotFreeze = (t: Track) => whyNot(t, 'freeze', 'frozen');
/** Why neither a track nor its clips can be turned into recordings (core/bounce.ts), or null if they can. */
export const whyNotRecorded = (t: Track) => whyNot(t, 'record', 'recorded');

/** Whether a track is to play as a recording of itself. */
export const isFrozen = (t: Track) => !!t.frozen && !t.off && whyNotFreeze(t) === null;

/** The song with a track frozen or not. */
export const freezeTrack = (s: Song, id: string, on: boolean): Song =>
  updateTrack(s, id, ({ frozen: _was, ...t }) => (on ? { ...t, frozen: true } : t));

/** A track's instrument as a song of its own, to be recorded from its first beat to `to`. */
export interface FrozenPart { song: Song; to: number }

/** The lanes that move the instrument; those of volume and pan move the track, frozen or not. */
function playedLanes({ vol: _vol, pan: _pan, ...own }: Lanes): { lanes?: Lanes } { return Object.keys(own).length ? { lanes: own } : {}; }

const playedClip = ({ lanes, waves: _waves, ...c }: Clip, i: number): Clip => ({ ...c, id: `clip-${i}`, ...(lanes ? playedLanes(lanes) : {}) });

/** A song that is nothing but some clips played by a track's instrument, as loud as it is before its place in the mix. */
export function playedAlone(s: Song, t: Track, clips: Clip[]): Song {
  const { bpm, beatsPerBar, meters, tempos, swing, key, keys, chords } = s;
  return {
    bpm, beatsPerBar, ...(meters ? { meters } : {}), ...(tempos ? { tempos } : {}), ...(swing ? { swing } : {}), ...(key ? { key } : {}), ...(keys ? { keys } : {}), ...(chords ? { chords } : {}),
    tracks: [{ id: 'frozen', color: '#000000', instrument: t.instrument, clips, vol: 1, pan: 0 }],
  };
}

/** What is recorded of a track, or null while the song has no end to record to, or is too long. */
export function frozenPart(s: Song, t: Track): FrozenPart | null {
  // To the end of the whole song: a sequencer or a drone plays on where the track has no clips
  const to = lastBarEnd(s);
  if (!to || secondsBetween(s, 0, to) > MOST_FROZEN) return null;
  return { to, song: playedAlone(s, t, t.clips.filter(c => c.kind === 'notes').map(playedClip)) };
}

/** A module without what only the user sees, or a hand turns. */
const heardModule = ({ midi: _midi, ctl: _ctl, ...m }: ModuleState) => m;
const heardPatch = (p: Patch) => ({ modules: p.modules.map(heardModule), cables: p.cables.map(c => [c.from.m, c.from.p, c.to.m, c.to.p]) });

/** What a recording depends on: its key, short enough to keep it by, and the samples it plays. */
export interface FrozenNeed { key: string; samples: readonly string[] }

/** What the recording of a part depends on. version: of the app, as another may sound different. */
export function frozenNeed({ song, to }: FrozenPart, version: string): FrozenNeed {
  const [t] = song.tracks, patch = enginePatch(t.instrument);
  const text = JSON.stringify([version, to, FROZEN_TAIL, { ...song, tracks: [] }, t.clips.map(c => withoutLook(unlinked(c))), heardPatch(patch)]);
  return { key: `${hash(text, 1)}${hash(text, 2)}`, samples: [...new Set(patch.modules.flatMap(samplesOf))] };
}

/** A number of 53 bits for a text, as 11 letters and digits, well spread (cyrb53). Two of them never meet by chance here. */
function hash(text: string, seed: number): string {
  let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}

/** A stretch of a recording that is not silent: when it begins, in seconds, and its channels, one where both sides are the same. */
export interface SoundPiece { at: number; channels: Float32Array[] }

/** Below this nothing is heard: −100 dB. Silence shorter than this many seconds is kept, as many small pieces would cost more than they save. */
const SILENT = 1e-5, SHORT = 1;
/** Sound is looked through in blocks of this many samples. */
const BLOCK = 512;
/** Over how long a sound that still goes on at the end is faded out, in seconds. */
const FADE = 0.5;

/** The parts of a recording worth keeping, as copies. A song has many rests, and most instruments are the same on both sides. */
export function soundPieces(channels: readonly Float32Array[], rate: number): SoundPiece[] {
  const length = channels[0]?.length ?? 0, found: { from: number; to: number }[] = [];
  for (let at = 0; at < length; at += BLOCK) {
    const end = Math.min(length, at + BLOCK);
    if (!channels.some(c => { for (let i = at; i < end; i++) if (Math.abs(c[i]) > SILENT) return true; return false; })) continue;
    const last = found[found.length - 1];
    if (last && at - last.to < SHORT * rate) last.to = end; else found.push({ from: at, to: end });
  }
  return found.map(({ from, to }) => {
    const out = channels.map(c => c.slice(from, to)), same = out.length > 1 && out[0].every((v, i) => v === out[1][i]);
    if (to === length) for (const c of out) { const n = Math.min(c.length, Math.round(FADE * rate)); for (let i = 0; i < n; i++) c[c.length - 1 - i] *= i / n; }
    return { at: from / rate, channels: same ? [out[0]] : out };
  });
}
