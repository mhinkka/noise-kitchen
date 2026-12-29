// The lane of a track while it is recorded: its clips with those that grow, drawn anew some ten times a second. Only this lane is, not the list of tracks.
import { useEffect, useState } from 'react';
import type { Song } from '../../core/song';
import { useLatest } from '../hooks';
import { Lane } from './lane';
import type { LiveClips, LiveTrack } from './liveClips';

/** How often it is drawn, in ms. */
const EVERY = 90;

/** A Lane that shows what is being recorded on its track. */
export function LiveLane({ live, song, ...lane }: { live: LiveClips; song: Song } & Parameters<typeof Lane>[0]) {
  const [now, setNow] = useState<LiveTrack>(), latest = useLatest({ song, track: lane.track });
  useEffect(() => {
    const t = setInterval(() => setNow(live.of(latest.current.song, latest.current.track)), EVERY);
    return () => clearInterval(t);
  }, [live, latest]);
  return <Lane {...lane} track={now?.track ?? lane.track} red={now?.red} />;
}
