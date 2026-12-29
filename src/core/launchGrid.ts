// The grid of clips to launch: scenes, such as Verse and Chorus, are its columns, and the tracks its rows. A clip in it lies on no beat of the song: it
// starts at beat 0 and repeats as a whole from wherever it is launched (core/launch.ts). Pure rules for making and changing the grid. See decision 115.
import { clipWithin } from './clipCut';
import { freshLinks, unlinked } from './clipLinks';
import { isAudioClip } from './audioClips';
import { takeWrittenDown } from './followClips';
import { LANE_KINDS, withLane, type LanePoint } from './lanes';
import { uid } from './patch';
import { placedSections, sectionColor, type PlacedSection } from './sections';
import { slotClips, withSlots } from './slots';
import { MAX_SCENE_NAME, MAX_SCENE_ROUNDS, MAX_SCENES, MIN_LENGTH, updateTrack, type Clip, type Note, type Scene, type Song, type Track } from './song';
import { resizeClip } from './timeline';
import { writtenOut } from './writtenOut';

/** Slack for comparing beats. */
const HAIR = 1e-6;

/** The song's scenes, in their order. */
export const scenesOf = (s: Pick<Song, 'scenes'>): readonly Scene[] => s.scenes ?? [];

/** The name a scene goes by: its own, or its number. */
export function sceneName(s: Pick<Song, 'scenes'>, id: string): string {
  const i = scenesOf(s).findIndex(x => x.id === id), own = scenesOf(s)[i]?.name?.trim();
  return own || `Scene ${i + 1}`;
}

/** The colour a scene shows: its own, or that of its name, as sections have. */
export const sceneColor = (s: Pick<Song, 'scenes'>, x: Scene, palette?: readonly string[]) => sectionColor({ name: sceneName(s, x.id), color: x.color }, palette);

/** Where a clip to launch is. */
export interface SlotPlace { trackId: string; sceneId: string; clip: Clip }

/** Where the clip with this id is in the grid, if it is there. */
export function slotPlace(s: Song, clipId: string): SlotPlace | undefined {
  for (const t of s.tracks) for (const [sceneId, clip] of Object.entries(t.slots ?? {})) if (clip.id === clipId) return { trackId: t.id, sceneId, clip };
  return undefined;
}

/** The clip of a track in a scene, if it has one. */
export const slotOf = (s: Song, trackId: string, sceneId: string): Clip | undefined => s.tracks.find(t => t.id === trackId)?.slots?.[sceneId];

/** Whether any clip can be launched. */
export const hasSlots = (s: Song) => s.tracks.some(t => slotClips(t).length > 0);

// ---------------------------------------------------------------------------------------------------
// Scenes

/** The song with other scenes, and without the clips of those that are gone. */
function withScenes({ scenes: _old, ...s }: Song, scenes: readonly Scene[]): Song {
  const ids = new Set(scenes.map(x => x.id));
  const tracks = s.tracks.map(t => (Object.keys(t.slots ?? {}).some(id => !ids.has(id)) ? withSlots(t, Object.fromEntries(Object.entries(t.slots!).filter(([id]) => ids.has(id)))) : t));
  return { ...s, tracks, ...(scenes.length ? { scenes: [...scenes] } : {}) };
}

/** The song with an empty scene before the one at place `at`, or at the end; the song itself if it has as many as it may. id: its id, if it is to be known before. */
export function addScene(s: Song, name?: string, at = Infinity, id = uid('scene')): Song {
  const scenes = [...scenesOf(s)];
  if (scenes.length >= MAX_SCENES) return s;
  scenes.splice(Math.min(at, scenes.length), 0, { id, ...(name?.trim() ? { name: name.trim().slice(0, MAX_SCENE_NAME) } : {}) });
  return withScenes(s, scenes);
}

/** The song with something of a scene changed; undefined takes a field away. */
export function changeScene(s: Song, id: string, change: Partial<Omit<Scene, 'id'>>): Song {
  if (!scenesOf(s).some(x => x.id === id)) return s;
  return withScenes(s, scenesOf(s).map(x => {
    if (x.id !== id) return x;
    const { name, color, rounds } = { ...x, ...change };
    return {
      id, ...(name?.trim() ? { name: name.slice(0, MAX_SCENE_NAME) } : {}), ...(color ? { color } : {}),
      ...(rounds ? { rounds: Math.max(1, Math.min(MAX_SCENE_ROUNDS, Math.round(rounds))) } : {}),
    };
  }));
}

/** The song with a scene, and its clips, moved to another place, counted from 0. */
export function moveScene(s: Song, id: string, to: number): Song {
  const it = scenesOf(s).find(x => x.id === id), others = scenesOf(s).filter(x => x !== it), at = Math.max(0, Math.min(others.length, to));
  return !it || scenesOf(s)[at] === it ? s : withScenes(s, [...others.slice(0, at), it, ...others.slice(at)]);
}

/** The song without a scene and its clips. */
export const removeScene = (s: Song, id: string): Song => (scenesOf(s).some(x => x.id === id) ? withScenes(s, scenesOf(s).filter(x => x.id !== id)) : s);

/** The song with a copy of a scene and its clips right after it. Its clips are linked to each other as those were, but not to them. */
export function copyScene(s: Song, id: string): Song {
  const i = scenesOf(s).findIndex(x => x.id === id), copy = uid('scene'), out = i < 0 ? s : addScene(s, undefined, i + 1, copy), fresh = freshLinks();
  if (out === s) return s;
  const { id: _id, name, ...look } = scenesOf(s)[i];
  const named = changeScene(out, copy, { ...look, name: freeSceneName(s, name ?? sceneName(s, id)) });
  return { ...named, tracks: named.tracks.map(t => (t.slots?.[id] ? withSlots(t, { ...t.slots, [copy]: { ...fresh(t.slots[id]), id: uid('clip') } }) : t)) };
}

/** A name, with the next number if a scene has it already. */
export function freeSceneName(s: Pick<Song, 'scenes'>, name: string): string {
  const taken = new Set(scenesOf(s).map(x => sceneName(s, x.id).toLowerCase())), own = name.replace(/\s*\d+$/, '') || name;
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) if (!taken.has(`${own} ${n}`.toLowerCase())) return `${own} ${n}`;
}

// ---------------------------------------------------------------------------------------------------
// Clips in the grid

/** Whether a clip's rounds come out even at its end, so that it can go round and round by them. */
const even = ({ loop, length }: Clip) => !loop || loop >= length - HAIR || Math.abs(length / loop - Math.round(length / loop)) < 1e-3;

/**
 * A clip as the grid holds it: from beat 0, one round long. One whose repeats do not come out even at its end has them written out, so that all of
 * it repeats. s: the song it is in, if it is, for the chords it follows.
 */
export function asSlot(s: Song, c: Clip): Clip {
  // A recording is made ahead of playing, and nobody knows over which chords it will be launched: it stays as it is heard here
  const whole = isAudioClip(c) ? (c.audio.follow ? takeWrittenDown(s, c, true)[0] : c) : even(c) ? c : unlinked(writtenOut(s, c).clip), { loop } = whole;
  const { loop: _loop, ...once } = whole;
  return { ...(loop && loop < whole.length ? whole : once), start: 0, length: loop && loop < whole.length ? loop : whole.length };
}

/** Whether a track can have clips to launch: one that plays something of its own. */
export const takesSlots = (t: Track) => !t.isGroup;

/** The song with a clip in a place of the grid, taking the place of the one there, if any. The clip is taken out of another place of the grid if it was in one. */
export function putSlot(s: Song, trackId: string, sceneId: string, clip: Clip): Song {
  const to = s.tracks.find(t => t.id === trackId);
  if (!to || !takesSlots(to) || !scenesOf(s).some(x => x.id === sceneId) || to.slots?.[sceneId] === clip) return s;
  const without = removeSlots(s, [clip.id]);
  return updateTrack(without, trackId, t => withSlots(t, { ...t.slots, [sceneId]: clip.start === 0 ? clip : asSlot(s, clip) }));
}

/** The song without the clips to launch that have these ids; the song itself if it has none of them. */
export function removeSlots(s: Song, ids: readonly string[]): Song {
  if (!s.tracks.some(t => slotClips(t).some(c => ids.includes(c.id)))) return s;
  return { ...s, tracks: s.tracks.map(t => (slotClips(t).some(c => ids.includes(c.id)) ? withSlots(t, Object.fromEntries(Object.entries(t.slots!).filter(([, c]) => !ids.includes(c.id)))) : t)) };
}

/** The song with a clip of the grid moved to another place of it. What is there goes where that came from, so that nothing is lost. */
export function moveSlot(s: Song, clipId: string, trackId: string, sceneId: string): Song {
  const from = slotPlace(s, clipId), there = slotOf(s, trackId, sceneId);
  if (!from || there === from.clip) return s;
  const moved = putSlot(s, trackId, sceneId, from.clip);
  return there && moved !== s ? putSlot(moved, from.trackId, from.sceneId, there) : moved;
}

/** The song with a clip of the grid changed by fn. */
export function changeSlot(s: Song, clipId: string, fn: (c: Clip) => Clip): Song {
  const at = slotPlace(s, clipId), next = at && fn(at.clip);
  return !at || next === at.clip ? s : updateTrack(s, at.trackId, t => withSlots(t, { ...t.slots, [at.sceneId]: next! }));
}

/** A clip of the grid that lasts so many beats before it starts over. Its notes stay: those past its end wait for it to be longer again. */
export const slotLength = (c: Clip, beats: number): Clip => {
  const { loop, ...rest } = c, length = Math.max(MIN_LENGTH, beats);
  return loop && length < loop ? { ...rest, length } : { ...c, length };
};

/** A clip of the grid for the timeline, at a beat: one round of it, that repeats when it is made longer. */
export const placedSlot = (c: Clip, start: number): Clip => ({ ...unlinked(c), id: uid('clip'), start, ...(isAudioClip(c) ? {} : { loop: c.loop ?? c.length }) });

// ---------------------------------------------------------------------------------------------------
// Scenes from the sections of the song

/** A clip that lies within a section, from the section's first beat to its last. own: a song that holds it. */
function overSection(own: Song, c: Clip, at: PlacedSection): Clip {
  // It fills the section by its repeats already: they are kept. Those of a recording cannot be written out, so it repeats from the start of the scene
  const fills = Math.abs(c.start - at.start) < HAIR && Math.abs(c.length - at.length) < HAIR;
  if (c.loop && c.loop < c.length && (isAudioClip(c) || (fills && even(c)))) return { ...unlinked(c), start: 0 };
  const { loop: _loop, ...whole } = unlinked(writtenOut(own, c).clip);
  // What it does not play must not come out as it is made as long as the section
  const once: Clip = { ...whole, notes: whole.notes.filter(n => n.start >= 0 && n.start < c.length).map(n => ({ ...n, length: Math.min(n.length, c.length - n.start) })) };
  return { ...resizeClip(resizeClip(once, 'start', at.start), 'end', at.end), start: 0 };
}

/** Clips over the same beats as one. */
function merged(clips: readonly Clip[]): Clip {
  const [first] = clips, notes: Note[] = clips.flatMap(c => c.notes.filter(n => n.start >= 0 && n.start < c.length)).sort((a, b) => a.start - b.start);
  return LANE_KINDS.reduce<Clip>((out, k) => {
    const points = clips.flatMap(c => c.lanes?.[k] ?? []);
    return points.length ? withLane(out, k, [...points].sort((a, b) => a[0] - b[0]) as LanePoint[]) : out;
  }, { id: first.id, kind: 'notes', start: 0, length: first.length, notes });
}

/** What a track plays in a section, as one clip to launch. Of several recordings, which cannot be made one, the longest is taken; lost: how many were not. */
export function sectionClip(s: Song, t: Track, at: PlacedSection): { clip?: Clip; lost: number } {
  const parts = t.clips.flatMap(c => {
    // One that follows the chords is written down as it is heard before it is cut, and follows them no more: where it is launched there may be others
    const { follow: _follow, takes: _takes, ...plain } = c.follow ? writtenOut(s, c).clip : c;
    return clipWithin(plain, { from: at.start, to: at.end }, s, t).map(x => ({ x, length: x.length }));
  });
  if (!parts.length) return { lost: 0 };
  const audio = parts.filter(p => isAudioClip(p.x)).sort((a, b) => b.length - a.length), notes = parts.filter(p => !isAudioClip(p.x));
  const taken = notes.length ? notes.map(p => p.x) : [audio[0].x], own = { ...s, tracks: [{ ...t, clips: taken }] };
  const over = taken.map(c => overSection(own, c, at)), clip = over.length === 1 ? over[0] : merged(over);
  return { clip: { ...asSlot(own, clip), id: uid('clip') }, lost: audio.length - (notes.length ? 0 : 1) };
}

/** The song with a scene for each of its sections, in which each track plays what it plays there. lost: how many recordings found no place; full: whether there was no room for them all. */
export function scenesFromSections(s: Song): { song: Song; lost: number; full: boolean } {
  let out = s, lost = 0, full = false;
  for (const at of placedSections(s)) {
    if (scenesOf(out).length >= MAX_SCENES) { full = true; break; }
    const id = uid('scene');
    out = addScene(out, at.name, Infinity, id);
    if (at.color) out = changeScene(out, id, { color: at.color });
    for (const t of s.tracks) {
      const { clip, lost: more } = sectionClip(s, t, at);
      lost += more;
      if (clip) out = putSlot(out, t.id, id, clip);
    }
  }
  return { song: out, lost, full };
}
