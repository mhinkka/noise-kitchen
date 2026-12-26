// The playhead's place over a reload of the page: left for the next page with what the views remember (viewMemory.ts), and given back to the
// same song. It does not play on by itself, as browsers allow no sound before a click or a key.
import type { Transport } from '../audio/transport';
import type { Song } from '../core/song';
import type { ViewMemory } from './viewMemory';

/** What is left: the beat, and which song it is a place in. */
interface Place { of: string; beat: number }

/** Tells one song from another by its tracks, as a place in one means nothing in the next. */
const markOf = (s: Song) => s.tracks.map(t => t.id).join(' ');

/** Puts the playhead back where the last page had it, and leaves it for the next. initial: the song the page starts with; song: the one it has as it goes away. */
export function keepPlace(transport: Pick<Transport, 'seek' | 'restsAt'>, memory: Pick<ViewMemory, 'take' | 'watch'>, initial: Song, song: () => Song) {
  const left = memory.take('playhead') as Partial<Place> | null | undefined;
  if (left && left.of === markOf(initial) && Number.isFinite(left.beat)) transport.seek(left.beat!);
  memory.watch('playhead', (): Place => ({ of: markOf(song()), beat: transport.restsAt }));
}
