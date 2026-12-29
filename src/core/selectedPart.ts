// The part of a take or of the recordings that is selected, to copy, cut or delete it. It is kept in the song, as the stretch of the loop is, so that selecting
// it is an undo step, and undoing what was done with it selects it again. There is one at a time, so that a key means one thing. Pure rules;
// ui/tracks/useTakePart.tsx and ui/recording/usePart.tsx select it. See decision 226.
import type { Song } from './song';

/** A stretch of a track, in beats. */
export interface SelectedPart {
  trackId: string;
  from: number;
  to: number;
  /** The row of the take it is a part of (core/takeRows.ts); missing for a part of what plays, selected over the waves in the recording editor. */
  row?: number;
  /** The clip of the grid it is in, if it is not on the timeline (core/slotSong.ts). */
  slot?: string;
}

/** The part selected in the rows of a track's takes. */
export function rowPartOf({ part }: Pick<Song, 'part'>, trackId: string): (SelectedPart & { row: number }) | null {
  return part?.trackId === trackId && part.row !== undefined && part.slot === undefined ? { ...part, row: part.row } : null;
}

/** The part selected over the waves of a track's recordings. */
export const wavePartOf = ({ part }: Pick<Song, 'part'>, trackId: string): SelectedPart | undefined =>
  (part?.trackId === trackId && part.row === undefined && part.slot === undefined ? part : undefined);

const FIELDS = ['trackId', 'from', 'to', 'row', 'slot'] as const;

/** The song with a part selected, or none; the song itself if that is so already. */
export function withPart(s: Song, to: SelectedPart | null): Song {
  const { part, ...rest } = s;
  if (to ? part && FIELDS.every(f => part[f] === to[f]) : !part) return s;
  if (!to) return rest;
  const { trackId, from, to: end, row, slot } = to;
  return { ...rest, part: { trackId, from, to: end, ...(row === undefined ? {} : { row }), ...(slot === undefined ? {} : { slot }) } };
}

/** The part of a song read back. trackIds: the ids its tracks have now, by those they were saved with. */
export function sanitizePart(x: unknown, trackIds: ReadonlyMap<string, string>): SelectedPart | undefined {
  const { trackId, from, to, row, slot } = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, id = typeof trackId === 'string' ? trackIds.get(trackId) : undefined;
  if (id === undefined || typeof from !== 'number' || typeof to !== 'number' || !(from >= 0) || !(to > from) || !Number.isFinite(to)) return undefined;
  return { trackId: id, from, to, ...(Number.isInteger(row) && (row as number) >= 0 ? { row: row as number } : {}), ...(typeof slot === 'string' ? { slot } : {}) };
}
