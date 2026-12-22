// Where a sample is used, anywhere in this browser: for the samples window and for the properties of a sample.
import { useMemo } from 'react';
import type { SampleHolder, SamplePlace } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { useSavedVersion } from '../savedChanges';
import { sampleHolders } from './sampleHolders';

/** All that can use samples: the tracks of the open song and all that is saved, read again when either changes. */
export function useSampleHolders(song: Song): SampleHolder[] {
  const saved = useSavedVersion();
  return useMemo(() => { void saved; return sampleHolders(song); }, [song, saved]);
}

/** The places that use a sample, as a list. onTrack: shows a track of the open song. */
export function UsedIn({ places, onTrack }: { places: readonly SamplePlace[]; onTrack(id: string): void }) {
  return places.length
    ? <ul className="smw-uses">{places.map((p, i) => <li key={i}>{p.track ? <button className="smw-link" onClick={() => onTrack(p.track!)}>{p.text}</button> : p.text}</li>)}</ul>
    : <p className="empty">Nothing in this browser uses it.</p>;
}
