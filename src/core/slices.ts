// Slicing recordings to keys: which pieces they are cut into, each for a key of a MULTI, and the song with that instrument and the notes that play
// the pieces where they were. Pure rules: core/bounce.ts has each piece rendered, as any recording made. See decision 130.
import { isAudioClip, type AudioClip, type AudioTake } from './audioClips';
import { paceOf } from './audioTime';
import { EDGE } from './clipFades';
import { cutAtAll, hitPlaces, MOST_CUTS, strongest, type Hit } from './hits';
import { MAX_GAIN, MAX_ZONES, type Multi } from './multi';
import { buildPatch, makeModule } from './patch';
import { addedTrack, makeClip, mixTrack, pasteTrack, renameTrack, trackName, updateTrack, type Clip, type Note, type Song, type Track } from './song';
import { secondsBetween } from './songTime';
import { rejoin } from './takePicking';
import { firstSound } from './takeRounds';
import { placedClips } from './timeline';
import type { Patch } from './types';

/** The key of the first piece: C2. */
export const FIRST_KEY = 36;
/** The longest piece a key plays, in seconds. */
const MOST_SECS = 60;
/** How near a cut is to a hit to have been made for it, in seconds. */
const NEAR = 0.02;

/** What is sliced. track: whose; from: the clips it is made of; pieces: a sound for each key; plays: which of them sounds when, in beats; fewer: some hits or cuts were left out to have a key for each. */
export interface Slices { track: string; from: readonly string[]; pieces: readonly AudioClip[]; plays: readonly { piece: number; start: number; length: number }[]; fewer: boolean }

/** How strong the hit is that a piece begins with; 0 if it begins with none. */
function hitOf(c: AudioClip, s: Song, hits: readonly Hit[]): number {
  const first = firstSound(s, c.start, c.audio), secs = secondsBetween(paceOf(s, c.audio, first), first, c.start), at = (c.audio.back ? c.audio.secs - secs : secs) + EDGE;
  return hits.reduce((most, h) => (Math.abs(h.at - at) < NEAR ? Math.max(most, h.strength) : most), 0);
}

/** What two pieces that sound the same have in common, as the rounds of a loop do: they share a key. */
function soundKey(c: AudioClip, s: Song): string {
  const { sample, at, secs, bpm, paces, semis, back, gain, levels, bends, fadeIn, fadeOut } = c.audio;
  return JSON.stringify([sample, secs, bpm, paces, semis, back, gain, levels, bends, fadeIn, fadeOut, ...[at, c.length, c.loop ?? 0, secondsBetween(s, c.start, c.start + c.length)].map(x => x.toFixed(3))]);
}

/**
 * How recordings of one track are sliced: a single one at its hits, several as they are cut already. Where they are more than a MULTI has keys,
 * those that go on into each other are put together again, at the weakest hits first. hits: those of a sample. A text says why it cannot be done.
 */
export function planSlices(s: Song, ids: readonly string[], hits: (sample: string) => readonly Hit[]): Slices | string {
  const placed = placedClips(s, ids).filter(p => isAudioClip(p.clip)), track = placed[0]?.trackId;
  if (!track) return 'Only recordings on the timeline can be sliced to keys.';
  if (placed.some(p => p.trackId !== track)) return 'Select recordings of one track to slice them to keys.';
  const from = placed.map(p => p.clip.id);
  let cut = s;
  if (placed.length === 1) {
    const clip = placed[0].clip as AudioClip, places = strongest(hitPlaces(clip, s, hits(clip.audio.sample)), MOST_CUTS);
    if (!places.length) return 'No hits were found in this recording. Split it where you want, then select the pieces.';
    cut = cutAtAll(s, [{ id: clip.id, beats: places.map(p => p.beat) }]).song;
  }
  const old = new Set(s.tracks.flatMap(t => t.clips.map(c => c.id)));
  let pieces = cut.tracks.find(t => t.id === track)!.clips.filter(isAudioClip).filter(c => from.includes(c.id) || !old.has(c.id)).sort((a, b) => a.start - b.start);
  const count = () => new Set(pieces.map(c => soundKey(c, s))).size, had = pieces.length;
  while (count() > MAX_ZONES) {
    let weakest = -1, least = Infinity;
    for (let i = 1; i < pieces.length; i++) {
      const strength = hitOf(pieces[i], s, hits(pieces[i].audio.sample));
      if (strength < least && rejoin([pieces[i - 1], pieces[i]]).length === 1) { weakest = i; least = strength; }
    }
    if (weakest < 0) return `These are ${count()} different pieces, and a MULTI has ${MAX_ZONES} keys at most. Select fewer.`;
    pieces = [...pieces.slice(0, weakest - 1), ...rejoin([pieces[weakest - 1], pieces[weakest]]).filter(isAudioClip), ...pieces.slice(weakest + 1)];
  }
  if (pieces.some(c => secondsBetween(s, c.start, c.start + c.length) > MOST_SECS)) return `A piece is longer than ${MOST_SECS} seconds, which is too long for a key. Split it first.`;
  const keys = new Map<string, number>(), kinds: AudioClip[] = [];
  const plays = pieces.map(c => {
    const key = soundKey(c, s);
    if (!keys.has(key)) { keys.set(key, kinds.length); kinds.push(c); }
    return { piece: keys.get(key)!, start: c.start, length: c.length };
  });
  return { track, from, pieces: kinds, plays, fewer: pieces.length < had };
}

/** The instrument that plays the pieces, one to a key: KEYS into MULTI into AUDIO, with all volumes up, so that they are as loud as they were. */
function sliceInstrument(name: string, multi: Multi): Patch {
  const modules = [makeModule('keys', 'keys', { vib: 0 }), { ...makeModule('multi', 'multi', { level: 1, rel: 0.02 }), multi }, makeModule('audio', 'out', { vol: 1 })];
  return {
    ...buildPatch(modules, [['keys', 'pv', 'multi', 'voct', 0], ['keys', 'pg', 'multi', 'gate', 1], ['keys', 'pvel', 'multi', 'vel', 2], ['multi', 'l', 'out', 'l', 3], ['multi', 'r', 'out', 'r', 4]]),
    name, desc: 'Pieces of a recording, each on a key of its own from C2 up. Turn up **Release** to hear more of a piece when its key is let go early.',
  };
}

/** Whether the pieces are all that their track plays, so that it can be switched off and nothing else falls silent. */
export const isAllOf = (t: Track, { from }: Pick<Slices, 'from'>) => t.clips.every(c => from.includes(c.id)) && !Object.keys(t.slots ?? {}).length;

/**
 * The song with the pieces on a new track below theirs, in its place in the mix, and a clip of notes that plays them where they were. The old track is
 * switched off, or, if it has more to play, the pieces are taken away from it. made: the recording of each piece, by its id; one left out was silent.
 */
export function withSlices(s: Song, slices: Slices, made: ReadonlyMap<string, readonly Clip[]>): Song {
  const t = s.tracks.find(x => x.id === slices.track), { pieces, plays } = slices;
  const takes = pieces.map((p): AudioTake | undefined => made.get(p.id)?.[0]?.audio), heard = plays.filter(p => takes[p.piece]);
  if (!t || !heard.length) return s;
  const start = Math.min(...heard.map(p => p.start)), end = Math.max(...heard.map(p => p.start + p.length));
  const notes = heard.map((p): Note => ({ pitch: FIRST_KEY + p.piece, start: p.start - start, length: p.length, vel: 1 }));
  const zones = takes.flatMap((take, i) => { const key = FIRST_KEY + i; return take ? [{ sample: take.sample, low: key, high: key, root: key, cents: 0, gain: Math.min(MAX_GAIN, take.gain ?? 1), pan: 0 }] : []; });
  const name = `${trackName(t)} (slices)`, { slots: _slots, frozen: _frozen, mic: _mic, off: _off, ...mix } = t;
  const pasted = pasteTrack(s, { ...mix, instrument: sliceInstrument(name, { zones }), clips: [makeClip(start, end - start, notes)] }, t.id), track = addedTrack(s, pasted)!;
  const named = renameTrack(pasted, track.id, name);
  if (!isAllOf(t, slices)) return updateTrack(named, t.id, x => ({ ...x, clips: x.clips.filter(c => !slices.from.includes(c.id)) }));
  const off = mixTrack(named, t.id, { off: true, solo: false });
  return { ...off, tracks: off.tracks.map(x => (x.duck?.by === t.id ? { ...x, duck: { ...x.duck, by: track.id } } : x)) };
}
