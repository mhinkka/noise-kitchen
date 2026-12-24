// One row of the tracks: the place it takes in the list, and in it the track's head and lane, with the lines of its knobs below. While the track is
// dragged they float under the pointer, and the place shows where it will land.
import type { Track } from '../../core/song';
import { useLift, type Lift } from '../lift';

/** The row. group: the one it is in, if any; shown: its instrument is in the rack; lift: where it is held while it is dragged; onto: a dragged track lies on it, to be grouped with it; joins: what a drop would group this one with; takes, lines: the rows below. */
export function TrackRow({ track: t, group, shown, lift, onto, joins, takes, lines, children }: { track: Track; group?: Track; shown: boolean; lift: Lift | null; onto?: boolean; joins?: string; takes?: React.ReactNode; lines?: React.ReactNode; children: React.ReactNode }) {
  const el = useLift<HTMLDivElement>(lift);
  return (
    <li className={'trk-slot' + (lift ? ' open' : '') + (onto ? ' onto' : '') + (group ? ' in-group' : '') + (group?.mute || group?.off ? ' silent-group' : '')} data-track={t.id} style={{ '--trk': t.color, ...(group ? { '--grp': group.color } : {}) } as React.CSSProperties}>
      <div ref={el} className={'trk-row' + (shown ? ' shown' : '') + (t.off ? ' is-off' : '') + (t.mute ? ' is-mute' : '') + (lift ? ' lifted' : '') + (joins ? ' joins' : '')}><div className="trk-main">{children}</div>{joins && <b className="trk-joins" role="status">{joins}</b>}{takes}{lines}</div>
    </li>
  );
}
