// Playing notes from a module's panel, such as the KEYS keyboard.
import { useCallback, useEffect, useRef } from 'react';
import type { NoteReceiver } from '../audio/noteReceiver';
import { useLatest } from './hooks';

/** A module played from its panel. */
type Player = NoteReceiver & { release(): void };

/**
 * Wraps a panel's audio getter for playing notes: when the panel goes away (a sub-patch is opened, or
 * another instrument shown) with keys still down, the module lets go of them, as nothing else would.
 */
export function useLiveNotes<T extends Player>(audio: () => T | undefined): () => T | undefined {
  const latestRef = useLatest(audio);
  // The module itself is kept: once the panel is going, its id may no longer lead to it
  const played = useRef<T | undefined>(undefined);
  useEffect(() => () => { played.current?.release(); }, []);
  return useCallback(() => {
    const m = latestRef.current();
    if (m) played.current = m;
    return m;
  }, [latestRef]);
}
