// Which part of a song is analysed: the whole mix, one track as it is in the mix, or the mix without that track; and which bars. Pure rules.
import { barAt, barOf, barsBetween, beatOfBar } from '../bars';
import { barCount, activeLoop, type Song } from '../song';
import { isEffectTrack } from '../sends';
import { heardAlone, heardTracks } from '../songShare';
import { secondsBetween } from '../songTime';

/** A stretch of the song, in beats. */
export interface BarStretch { from: number; to: number }

/** What of the song is meant. */
export type SongPiece = 'mix' | { track: string } | { without: string };

/** The song that plays only that; null if it would be silent, as for a track that is muted. */
export function pieceOf(s: Song, piece: SongPiece): Song | null {
  if (piece === 'mix') return heardTracks(s).length ? s : null;
  if ('track' in piece) {
    if (s.tracks.some(t => t.id === piece.track && isEffectTrack(t))) return null; // silence without what is sent to it
    // A group by itself is all of its tracks
    const inIt = s.tracks.filter(t => t.group === piece.track).map(t => t.id), alone = heardAlone(s, inIt.length ? inIt : [piece.track]);
    return alone.length ? { ...s, tracks: alone } : null;
  }
  // Those heard now stay heard, also where the track taken away was the one soloed
  const tracks = heardTracks(s).filter(t => t.id !== piece.without && t.group !== piece.without).map(({ mute: _mute, solo: _solo, ...t }) => t);
  return tracks.length ? { ...s, tracks } : null;
}

/** The most seconds shown at once: a render of more takes long, and its picture shows little. */
export const MOST_SECONDS = 60;

/** Whole bars around some beats, within the song, and no more than MOST_SECONDS of them. */
export function barsAround(s: Song, { from, to }: BarStretch): BarStretch {
  const at = (index: number) => barOf(s, index).start, last = Math.max(1, barCount(s)), first = Math.min(last - 1, barAt(s, Math.max(0, from)).index);
  let end = Math.min(last, Math.max(first + 1, (barsBetween(s, Math.max(0, from), to).pop()?.index ?? first) + 1));
  while (end > first + 1 && secondsBetween(s, at(first), at(end)) > MOST_SECONDS) end--;
  return { from: at(first), to: at(end) };
}

/** The stretches that can be shown: the loop, where one is in use, and the bars on screen. seen: what the timeline shows, in beats. */
export function stretchesOf(s: Song, seen: BarStretch | null): { id: 'loop' | 'seen'; at: BarStretch }[] {
  const loop = activeLoop(s);
  return [...(loop ? [{ id: 'loop' as const, at: barsAround(s, { from: loop.start, to: loop.end }) }] : []), { id: 'seen', at: barsAround(s, seen ?? { from: 0, to: beatOfBar(s, 9) }) }];
}
