// Copying clips between the grid and the timeline, by the clipboard and by menus. In the clipboard clips lie on a timeline: those of the grid one scene
// after another. Pasted into the grid, those that start together go into one scene. Pure rules.
import { unlinked, type LinkedCopy, asLinks, linkOrigin } from './clipLinks';
import { roundLength } from './launch';
import { addScene, asSlot, moveSlot, putSlot, scenesOf, slotOf, slotPlace, takesSlots } from './launchGrid';
import { uid } from './patch';
import { MAX_SCENES, type Clip, type Song } from './song';
import type { Copied } from './trackCopy';

/** A copy of clips of the grid as clips of a timeline, or null for none. */
export function copyOfSlots(s: Song, ids: readonly string[]): Copied | null {
  let start = 0;
  const at = new Map<string, number>();
  for (const { id } of scenesOf(s)) {
    if (!s.tracks.some(t => t.slots?.[id] && ids.includes(t.slots[id].id))) continue;
    at.set(id, start);
    start += roundLength(s, id);
  }
  const rows = s.tracks.map(t => [...at].flatMap(([scene, beat]) => { const c = t.slots?.[scene]; return c && ids.includes(c.id) ? [{ ...c, start: beat }] : []; }));
  const used = rows.flatMap((r, i) => (r.length ? [i] : []));
  return used.length ? { kind: 'clips', rows: rows.slice(used[0], used[used.length - 1] + 1) } : null;
}

/** The song with copied clips in the grid: the topmost on a track, the first in a scene, and what started later in the scenes after it, which are made where there are none. ids: the clips put there; lost: how many found no place. */
export function pasteSlots(s: Song, rows: readonly (readonly Clip[])[], trackId: string, sceneId: string, linked = false): { song: Song; ids: string[]; lost: number } {
  const starts = [...new Set(rows.flat().map(c => c.start))].sort((a, b) => a - b), tracks = s.tracks.filter(takesSlots);
  const top = Math.max(0, Math.min(tracks.findIndex(t => t.id === trackId), tracks.length - rows.length)), first = Math.max(0, scenesOf(s).findIndex(x => x.id === sceneId));
  let out = s, lost = 0;
  while (scenesOf(out).length < Math.min(MAX_SCENES, first + starts.length)) out = addScene(out);
  const ids: string[] = [];
  for (const [i, row] of rows.entries()) {
    for (const c of row) {
      const scene = scenesOf(out)[first + starts.indexOf(c.start)], track = tracks[top + i];
      if (!scene || !track) { lost++; continue; }
      out = putCopy(out, track.id, scene.id, c, linked);
      ids.push(out.tracks.find(t => t.id === track.id)!.slots![scene.id].id);
    }
  }
  return { song: out, ids, lost };
}

/** The song with a copy of a clip in a place of the grid. linked: it stays the same as that one, if it is in the song and one of notes. */
export function putCopy(s: Song, trackId: string, sceneId: string, c: Clip, linked = false): Song {
  const copy = { ...unlinked(asSlot(s, c)), id: uid('clip') };
  if (!linked) return putSlot(s, trackId, sceneId, copy);
  const [made]: LinkedCopy[] = asLinks(s, [{ trackId, clip: copy }], [c.id]);
  return linkOrigin(putSlot(s, trackId, sceneId, made.clip), made);
}

/** A place of the grid. */
export interface SlotAt { trackId: string; sceneId: string }

/** Where clips of the grid go when they are moved so many tracks down and scenes to the right; undefined if one would fall off the grid. */
export function shiftSlots(s: Song, ids: readonly string[], tracks: number, scenes: number): { clip: Clip; to: SlotAt }[] | undefined {
  const rows = s.tracks.filter(takesSlots).map(t => t.id), cols = scenesOf(s).map(x => x.id);
  const out = ids.flatMap(id => {
    const at = slotPlace(s, id), row = at ? rows.indexOf(at.trackId) : -1, col = at ? cols.indexOf(at.sceneId) : -1, trackId = rows[row + tracks], sceneId = cols[col + scenes];
    return at && trackId && sceneId ? [{ clip: at.clip, to: { trackId, sceneId }, order: row * tracks + col * scenes }] : [];
  });
  // The foremost first, so that none lands on another that is still to go
  return out.length === ids.length ? out.sort((a, b) => b.order - a.order) : undefined;
}

/** The song with clips of the grid moved, or copied, so far. What is where they go changes places with them, or gives way to the copies. ids: the clips there now. */
export function shiftedSlots(s: Song, moves: readonly { clip: Clip; to: SlotAt }[], copy = false, linked = false): { song: Song; ids: string[] } {
  const song = moves.reduce((x, { clip, to }) => (copy ? putCopy(x, to.trackId, to.sceneId, clip, linked) : moveSlot(x, clip.id, to.trackId, to.sceneId)), s);
  return { song, ids: moves.map(({ to }) => slotOf(song, to.trackId, to.sceneId)!.id) };
}

/** The song with copies of clips in the next scenes where all their places are empty, which are made if there are none; undefined if there is no room for more. */
export function duplicateSlots(s: Song, ids: readonly string[], linked = false): { song: Song; ids: string[] } | undefined {
  const last = Math.max(...ids.map(id => scenesOf(s).findIndex(x => x.id === slotPlace(s, id)?.sceneId)));
  let out = s;
  for (let by = 1; ; by++) {
    if (scenesOf(out).length <= last + by) out = addScene(out);
    const moves = shiftSlots(out, ids, 0, by);
    if (!moves) return undefined;
    if (moves.every(m => !slotOf(s, m.to.trackId, m.to.sceneId))) return shiftedSlots(out, moves, true, linked);
  }
}
