// The entries of a clip's menu that let the selected clips follow the chords of the song, or stop. The rules are in core/followClips.ts.
import { FOLLOW_WAYS, type FollowWay } from '../../core/chordFollow';
import { canFollow, followClips } from '../../core/followClips';
import type { Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { clipsLabel } from '../../core/undoLabels';
import type { ModMenuItem } from '../moduleMenu';
import type { SongEdits } from './songEdits';

/** What is chosen in the menu, by the act of its entry. */
const CHOICES: Record<string, FollowWay | null> = { 'follow:off': null, 'follow:shape': 'shape', 'follow:near': 'near' };
const TIPS: Record<string, string> = {
  'follow:off': 'The notes play as they are heard now, whatever becomes of the chords.',
  'follow:shape': 'The notes move with the root of the chord and stay as far from it: a third stays a third. For basses, riffs and melodies.',
  'follow:near': 'Each note goes to the nearest note of the chord there. For pads and held chords.',
};

/** The entries for some clips: none in a song without chords, and dimmed where no clip has pitches and a chord. */
export function followItems(s: Song, ids: readonly string[]): ModMenuItem[] {
  const placed = placedClips(s, ids), notes = placed.filter(p => p.clip.kind === 'notes');
  if (!notes.length || !(s.chords || notes.some(p => p.clip.follow))) return [];
  const able = notes.filter(p => p.clip.follow || canFollow(s, s.tracks.find(t => t.id === p.trackId)!, p.clip));
  const ways = new Set((able.length ? able : notes).map(p => p.clip.follow?.way ?? null));
  return Object.entries(CHOICES).map(([act, way], i) => ({
    act, label: way ? `Follow the chords: ${FOLLOW_WAYS[way]}` : 'Don’t follow the chords', tip: TIPS[act], sep: !i,
    disabled: !able.length, checked: ways.size === 1 && ways.has(way),
  }));
}

/** Carries out an entry of followItems, as one undo step. Returns whether it was one. */
export function pickFollow(act: string, ids: readonly string[], edits: SongEdits): boolean {
  if (!(act in CHOICES)) return false;
  const way = CHOICES[act];
  edits.change(s => followClips(s, ids, way), way ? `${clipsLabel('Made', ids.length)} follow the chords` : `${clipsLabel('Stopped', ids.length)} following the chords`);
  return true;
}
