// The marks of what a module gets from its track and the song without a cable (core/songFeeds.ts): a badge on the panel, with a sign for each kind,
// and a mark at the jacks it concerns.
import { useMemo } from 'react';
import type { Song, Track } from '../core/song';
import { songFeeds, type Feed, type FeedKind, type Feeds } from '../core/songFeeds';
import type { SubPath } from '../core/subPath';

/** The sign of each kind, drawn on 12 by 12. */
const SIGNS: Readonly<Record<FeedKind, string>> = {
  notes: 'M4.4 1.5 10 .6v7.2a1.7 1.5 0 1 1-1.2-1.4V3.2l-3.2.5v5.4a1.7 1.5 0 1 1-1.2-1.4z',
  tempo: 'M4.6.8h2.8l2.4 10.4H2.2zM5.5 2 4 8.6h2.1l2.3-4.2L7.2 3.6 6 6z',
  harmony: 'M1 3h7v1.6H1zM1 6h10v1.6H1zM1 9h7v1.6H1z',
  sound: 'M1 5h1.6v2H1zM3.6 3h1.6v6H3.6zM6.2 1h1.6v10H6.2zM8.8 4h1.6v4H8.8z',
};

/** What a badge or a jack says about feeds, for its tooltip. */
const told = (feeds: readonly Feed[]) => feeds.map(f => f.text).join(' ');

/**
 * What the modules at the level shown get without a cable. Panels are drawn again only when what they are given changes, so the map stays the same
 * object until something in it does, not until the next turn of a knob.
 */
export function useSongFeeds(song: Song, track: Track, here: SubPath): Feeds {
  const key = JSON.stringify([...songFeeds(song, track, here)]);
  return useMemo(() => new Map(JSON.parse(key) as [string, Feed[]][]), [key]);
}

/** The badge on the panel of a module. */
export function FeedBadge({ feeds }: { feeds: readonly Feed[] }) {
  const text = told(feeds);
  return (
    <span className="feed-tag" role="img" aria-label={`From the song: ${text}`} data-tip={`${text} No cable is needed for this.`} data-tip-title="From the song">
      {feeds.map(f => <svg key={f.kind} viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d={SIGNS[f.kind]} /></svg>)}
    </span>
  );
}

/** What an input says of what comes to it from the song, or undefined where nothing does. */
export function feedAt(feeds: readonly Feed[] | undefined, jack: string): string | undefined {
  const here = feeds?.filter(f => f.jacks.includes(jack));
  return here?.length ? told(here) : undefined;
}
