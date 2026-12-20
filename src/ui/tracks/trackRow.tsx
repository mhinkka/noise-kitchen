// One row of the tracks: the place it takes in the list, and in it the track's head and lane. While the track is
// dragged they float under the pointer, and the place shows where it will land.
import type { Track } from '../../core/song';
import { useLift, type Lift } from '../lift';

/** The row. shown: its instrument is in the rack; lift: where it is held while it is dragged. */
export function TrackRow({ track: t, shown, lift, children }: { track: Track; shown: boolean; lift: Lift | null; children: React.ReactNode }) {
  const el = useLift<HTMLDivElement>(lift);
  return (
    <li className={'trk-slot' + (lift ? ' open' : '')} data-track={t.id} style={{ '--trk': t.color } as React.CSSProperties}>
      <div ref={el} className={'trk-row' + (shown ? ' shown' : '') + (t.off ? ' is-off' : '') + (t.mute ? ' is-mute' : '') + (lift ? ' lifted' : '')}>{children}</div>
    </li>
  );
}
