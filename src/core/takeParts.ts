// Combining takes by hand: a part of one take is picked, copied, cut, deleted, or put in place of a part of another or the same, while the other takes
// there stay as they are. A take is told by its row (core/takeRows.ts). Pure rules; ui/tracks/useTakePart.tsx has the keys and the menu. See decision 224.
import { clipWithin } from './clipCut';
import { unlinked } from './clipLinks';
import { noteTakesIn, playingOnly } from './noteTakes';
import type { BeatRange } from './passage';
import type { CopiedClips } from './recordingPart';
import { putClip, type Clip, type Song, type Track } from './song';
import { withChoice, withoutChoice, withoutOthers } from './takeChoices';
import { droppingTakes, layTake, pickTake, rejoinedIn, withoutTake, type TakeAt } from './takePicking';
import { keysAbove, takeRowsOf, type InRow } from './takeRows';
import { placeCopies } from './trackCopy';

const trackOf = (s: Song, id: string) => s.tracks.find(t => t.id === id);
/** Which choice of each clip is in a row. */
function inRow(t: Track, row: number): TakeAt {
  const at = new Map((takeRowsOf(t)[row] ?? []).map(({ clip, k }) => [clip.id, k]));
  return c => at.get(c.id);
}

/** The song with the take of a row playing in a stretch, wherever it is there. */
export function pickRow(s: Song, trackId: string, row: number, range: BeatRange): Song {
  const t = trackOf(s, trackId);
  return t ? pickTake(s, trackId, inRow(t, row), range) : s;
}

/** The song without a part of the take in a row. It stays on both sides, and between them there are the other takes; where there is none, nothing. */
export function withoutRowPart(s: Song, trackId: string, row: number, range: BeatRange): Song {
  const t = trackOf(s, trackId);
  return t ? withoutTake(s, trackId, inRow(t, row), range) : s;
}

/** The song without the whole take in a row, in these clips or in all that have it. The other takes stay; a clip that has none goes. */
export function withoutRow(s: Song, trackId: string, row: number, among: (r: InRow) => boolean = () => true): Song {
  const t = trackOf(s, trackId), at = new Map((t ? takeRowsOf(t)[row] ?? [] : []).filter(among).map(({ clip, k }) => [clip.id, k]));
  return droppingTakes(s, [...at.keys()], c => withoutChoice(c, at.get(c.id)!));
}

/** A part of the take in a row, playing or not, as clips for the clipboard; null where it has nothing. */
export function copyRowPart(s: Song, trackId: string, row: number, range: BeatRange): CopiedClips | null {
  const t = trackOf(s, trackId);
  if (!t) return null;
  const clips = (takeRowsOf(t)[row] ?? []).flatMap(({ clip, k }) => clipWithin(clip, range, s, t).map((c): Clip => unlinked(playingOnly(withoutOthers(withChoice(c, k))))));
  return clips.length ? { kind: 'clips', rows: [clips] } : null;
}

/** What kind of clips a row has, if there is such a row. */
export const kindOfRow = (t: Pick<Track, 'clips'>, row: number): Clip['kind'] | undefined => takeRowsOf(t)[row]?.[0]?.clip.kind;
/** Whether what was copied can go into a row: clips of one track, all of the kind the row has. */
export const fitsRow = (t: Pick<Track, 'clips'>, row: number, { rows }: CopiedClips) => rows.length === 1 && rows[0].every(c => c.kind === kindOfRow(t, row));

/** Clips of notes that are to become parts of the take in a row, by the id it has nearest to them. */
function asPartOf(row: readonly InRow[], clips: readonly Clip[]): Clip[] {
  const ids = row.flatMap(({ clip, k }) => { const id = clip.audio ? '' : noteTakesIn(clip)[k].id; return id ? [{ id, clip }] : []; });
  const away = (a: Clip, b: Clip) => Math.max(a.start - b.start - b.length, b.start - a.start - a.length);
  return clips.map(c => {
    if (c.audio || !ids.length) return c;
    const { id } = ids.reduce((a, b) => (away(b.clip, c) < away(a.clip, c) ? b : a));
    return { ...c, takes: { id, now: 0, others: [] } };
  });
}

/** The song with copied clips of one track in place of what the take in a row has there, from a beat on. They play; the other takes stay under them. */
export function pasteInRow(s: Song, trackId: string, row: number, beat: number, { rows }: CopiedClips): Song {
  const t = trackOf(s, trackId);
  if (!t) return s;
  const all = takeRowsOf(t), above = keysAbove(all, row), placed = asPartOf(all[row] ?? [], placeCopies(s, rows, trackId, beat).map(p => unlinked(p.clip)));
  // All parts first, as what is put in may change the rows; from the last, as a clip that is cut keeps its id for what lies before the cut
  const which = inRow(t, row), free = [...placed].sort((a, b) => b.start - a.start).reduce((x, c) => withoutTake(x, trackId, which, { from: c.start, to: c.start + c.length }), s);
  const laid = layTake(placed.reduce((x, c) => putClip(x, trackId, c), free), placed.map(c => c.id), above);
  return rejoinedIn(laid, trackId, { from: Math.min(...placed.map(c => c.start)), to: Math.max(...placed.map(c => c.start + c.length)) });
}
