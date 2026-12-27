// Warns when the user plays a track that is not heard, as one that is muted: from the keys on screen, the computer keyboard, or a MIDI keyboard or its pads.
import { useEffect } from 'react';
import type { Engine } from '../audio/Engine';
import type { Song } from '../core/song';
import { whySilent } from '../core/whySilent';
import { useLatest } from './hooks';

/** The same warning comes again only after this long, in ms, so that it does not stay for as long as somebody plays. */
const AGAIN = 10_000;

/** Listens to the notes held by hand (an Observer of engine.held), and tells why none of them is heard. */
export function useSilentWarning(engine: Engine, song: Song, flash: (text: string) => void) {
  const latest = useLatest({ song, flash });
  useEffect(() => {
    let held = new Map<string, ReadonlySet<number>>(), last = { text: '', at: 0 };
    return engine.held.subscribe(() => {
      const { song: s, flash: tell } = latest.current, before = held;
      held = new Map(s.tracks.map(t => [t.id, engine.held.of(t.id)]));
      const struck = s.tracks.find(t => [...held.get(t.id)!].some(p => !before.get(t.id)?.has(p)));
      const text = struck && whySilent(s, struck.id), now = performance.now();
      if (!text || (text === last.text && now - last.at < AGAIN)) return;
      last = { text, at: now };
      tell(text);
    });
  }, [engine, latest]);
}
