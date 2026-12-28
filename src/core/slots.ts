// The clips of a track wherever they are: on its timeline, and in the grid of clips to launch (core/launchGrid.ts). A leaf file, so that whatever
// looks after clips can ask it: whoever means what plays along the timeline reads Track.clips, whoever means every clip there is asks here.
import type { Clip, Track } from './song';

/** The clips a track has to launch, in no order that counts. */
export const slotClips = (t: Pick<Track, 'slots'>): Clip[] => (t.slots ? Object.values(t.slots) : []);

/** Every clip of a track: those on the timeline first, then those to launch. */
export const allClips = (t: Pick<Track, 'clips' | 'slots'>): readonly Clip[] => (t.slots ? [...t.clips, ...slotClips(t)] : t.clips);

/** Whether any clip of a track has notes, on the timeline or in the grid. */
export const hasNotes = (t: Pick<Track, 'clips' | 'slots'>) => allClips(t).some(c => c.notes.length > 0);

/** A track with fn done to every clip, on the timeline and to launch. The track itself if fn changed none. */
export function mapClips(t: Track, fn: (c: Clip) => Clip): Track {
  let changed = false;
  const one = (c: Clip) => { const next = fn(c); changed ||= next !== c; return next; };
  const clips = t.clips.map(one), slots = t.slots && Object.fromEntries(Object.entries(t.slots).map(([id, c]) => [id, one(c)]));
  return changed ? { ...t, clips, ...(slots ? { slots } : {}) } : t;
}

/** A track with other clips to launch; without any, the field is left out. */
export function withSlots({ slots: _old, ...t }: Track, slots: Readonly<Record<string, Clip>>): Track {
  return Object.keys(slots).length ? { ...t, slots } : t;
}
