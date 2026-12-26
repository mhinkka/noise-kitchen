// Whole tracks and clips copied from a song, to be pasted into it or another one. Pure rules; ui/tracks/trackClipboard.ts
// keeps what was copied.
import { sanitizeSong, type Clip, type Song, type Track } from './song';
import { membersOf } from './groups';
import { lineSource, sanitizeSource, type LineSource } from './lineMoves';
import { copyClips, type PlacedClip } from './timeline';
import { clamp } from './params';

/** What was copied: a track, or clips by the row they were on, from the topmost. */
export type Copied = { kind: 'track'; track: Track; /** The tracks in it, if it is a group. */ members?: Track[] } | { kind: 'clips'; rows: Clip[][]; /** For each row, the lines under its clips, or null. */ lines?: (LineSource | null)[] };

/** A copy of a track, with those in it if it is a group, or null if there is no such track. */
export function copyTrack(s: Song, id: string): Copied | null {
  const track = s.tracks.find(t => t.id === id);
  return track ? { kind: 'track', track, ...(track.isGroup ? { members: membersOf(s, id) } : {}) } : null;
}

/** A copy of clips, or null for none. */
export function copyOfClips(s: Song, ids: readonly string[]): Copied | null {
  const rows = s.tracks.map(t => t.clips.filter(c => ids.includes(c.id)));
  const used = rows.flatMap((r, i) => (r.length ? [i] : []));
  if (!used.length) return null;
  const from = used[0], kept = rows.slice(from, used[used.length - 1] + 1);
  const lines = kept.map((r, i) => (r.length && lineSource(s.tracks[from + i], { start: Math.min(...r.map(c => c.start)), end: Math.max(...r.map(c => c.start + c.length)) })) || null);
  return { kind: 'clips', rows: kept, ...(lines.some(l => l) ? { lines } : {}) };
}

/** Copied clips placed with the first at a beat and the topmost on a track, or as near it as they fit above the last one. lines: those under them, by the row. */
export function placeCopies(s: Song, rows: readonly (readonly Clip[])[], trackId: string, beat: number, lines?: readonly (LineSource | null)[]): PlacedClip[] {
  const last = s.tracks.length - 1, top = clamp(s.tracks.findIndex(t => t.id === trackId), 0, Math.max(0, last - rows.length + 1));
  const by = beat - Math.min(...rows.flat().map(c => c.start));
  return copyClips(rows.flatMap((r, i) => r.map(clip => ({ trackId: s.tracks[Math.min(last, top + i)].id, clip: { ...clip, start: clip.start + by }, ...(lines?.[i] ? { brings: { source: lines[i], from: clip.start } } : {}) }))));
}

/** What was copied, checked after it was read back, or null if it is unusable. */
export function sanitizeCopied(x: unknown): Copied | null {
  if (!x || typeof x !== 'object') return null;
  const { kind, track, members, rows, lines } = x as Record<string, unknown>;
  // Checked as the tracks of a song are
  if (kind === 'track' && track && typeof track === 'object') {
    const all = [track, ...(Array.isArray(members) ? members : [])] as { slots?: unknown }[];
    // With the scenes that its clips to launch were in, whose ids say where they go in the same song
    const scenes = [...new Set(all.flatMap(t => Object.keys(t?.slots ?? {})))].map(id => ({ id }));
    const [first, ...inside] = sanitizeSong({ tracks: all, scenes })!.tracks;
    return { kind, track: first, ...(first.isGroup ? { members: inside.filter(t => t.group === first.id) } : {}) };
  }
  if (kind !== 'clips' || !Array.isArray(rows)) return null;
  const good = sanitizeSong({ tracks: rows.map(clips => ({ clips })) })!.tracks.map(t => t.clips);
  const under = Array.isArray(lines) ? good.map((_, i) => sanitizeSource(lines[i]) ?? null) : [];
  return good.some(r => r.length) ? { kind, rows: good, ...(under.some(l => l) ? { lines: under } : {}) } : null;
}
