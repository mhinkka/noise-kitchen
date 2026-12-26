// The entries of a clip's menu that let the selected clips follow the chords of the song, or stop. The rules are in core/followClips.ts. The notes of
// a recording are first listened for, in a worker.
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Melody } from '../../core/analysis/melody';
import { FOLLOW_WAYS, type FollowWay } from '../../core/chordFollow';
import { isAudioClip } from '../../core/audioClips';
import { canFollow, followClips, followWay } from '../../core/followClips';
import type { Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { clipsLabel } from '../../core/undoLabels';
import type { GroupedItem } from '../moduleMenu';
import type { SongEdits } from './songEdits';

/** What is chosen in the menu, by the act of its entry. */
const CHOICES: Record<string, FollowWay | null> = { 'follow:off': null, 'follow:shape': 'shape', 'follow:near': 'near' };
const TIPS: Record<string, string> = {
  'follow:off': 'The notes play as they are heard now, whatever becomes of the chords.',
  'follow:shape': 'The notes move with the root of the chord and stay as far from it: a third stays a third. For basses, riffs and melodies.',
  'follow:near': 'Each note goes to the nearest note of the chord there. For pads and held chords, and for singing, which sounds most natural when it moves little.',
};

/** The entries for some clips: none in a song without chords, and dimmed where no clip has pitches and a chord. */
export function followItems(s: Song, ids: readonly string[]): GroupedItem[] {
  const placed = placedClips(s, ids);
  if (!placed.length || !(s.chords || placed.some(p => followWay(p.clip)))) return [];
  const able = placed.filter(p => followWay(p.clip) || canFollow(s, s.tracks.find(t => t.id === p.trackId)!, p.clip));
  const ways = new Set((able.length ? able : placed).map(p => followWay(p.clip) ?? null)), recorded = able.some(p => isAudioClip(p.clip) && !followWay(p.clip));
  return Object.entries(CHOICES).map(([act, way]) => ({
    act, label: way ? `Follow the chords: ${FOLLOW_WAYS[way]}` : 'Don’t follow the chords', tip: `${TIPS[act]}${way && recorded ? ' A recording can follow if it is of one voice or instrument at a time.' : ''}`,
    disabled: !able.length, checked: ways.size === 1 && ways.has(way),
  }));
}

/** Carries out an entry of followItems, as one undo step, once the recordings among the clips have been listened to. song: the song as it is then. Returns whether it was such an entry. */
export function pickFollow(act: string, ids: readonly string[], song: () => Song, edits: SongEdits, ctx: BaseAudioContext, flash: (text: string) => void): boolean {
  if (!(act in CHOICES)) return false;
  void follow(CHOICES[act], ids, song, edits, ctx, flash);
  return true;
}

async function follow(way: FollowWay | null, ids: readonly string[], song: () => Song, edits: SongEdits, ctx: BaseAudioContext, flash: (text: string) => void) {
  const label = way ? `${clipsLabel('Made', ids.length)} follow the chords` : `${clipsLabel('Stopped', ids.length)} following the chords`;
  const fresh = way ? placedClips(song(), ids).flatMap(p => (isAudioClip(p.clip) && !p.clip.audio.follow ? [p.clip] : [])) : [], heard = new Map<string, Melody | null>();
  if (fresh.length) {
    flash('Listening for the notes…');
    for (const id of new Set(fresh.map(c => c.audio.sample))) heard.set(id, await soundAnalysis.melody(ctx, id).catch(() => null));
  }
  const now = song(), next = followClips(now, ids, way, id => heard.get(id));
  if (next !== now) edits.change(s => (s === now ? next : followClips(s, ids, way, id => heard.get(id))), label);
  if (!fresh.length) return;
  const deaf = placedClips(next, fresh.map(c => c.id)).filter(p => !followWay(p.clip)).length, late = fresh.some(c => (heard.get(c.audio.sample)?.heard ?? Infinity) + 1 < c.audio.secs);
  if (deaf) flash(`${deaf === fresh.length ? '' : `${deaf} of the recordings stayed as they are. `}No notes could be followed there. It works for one voice or instrument at a time, without much noise, where the song has chords.`);
  else flash(`${fresh.length === 1 ? 'The recording follows' : 'The recordings follow'} the chords: change one, and it is bent along.${late ? ' Only the first three minutes of it were listened to.' : ''}`);
}
