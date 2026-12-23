// The pitches that sound now, for lighting the keys that show them: of KEYS and of the piano roll.
import { useMemo, useState } from 'react';
import { useRaf } from './hooks';

/** Follows what `now` gives, on every frame. The set stays the same until something changes. */
export function useSoundingPitches(now: () => readonly number[]): ReadonlySet<number> {
  // As text, so that a frame in which nothing changed draws nothing
  const [text, setText] = useState('');
  useRaf(() => setText(now().join()), true);
  return useMemo(() => new Set(text ? text.split(',').map(Number) : []), [text]);
}
