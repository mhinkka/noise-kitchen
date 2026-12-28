// Playing notes from a module's panel, such as the KEYS keyboard.
import { useCallback, useEffect, useRef } from 'react';
import type { NoteReceiver } from '../audio/noteReceiver';
import { useLatest } from './hooks';

/** A module played from its panel. */
type Player = NoteReceiver & { release(): void; anyOutputPatched(): boolean };

/** What a panel listens to for notes: the computer keyboard, or MIDI. */
export type LiveInput = 'keys' | 'midi';

/** The panels on the rack that play notes now. */
const panels = new Set<{ hears: readonly LiveInput[]; audio(): Player | undefined; takes(): boolean }>();

/**
 * Whether a panel on the rack already plays the notes of an input, so that nothing else has to. One whose module
 * is patched to nothing does not count, as it could not be heard, nor one that leaves the notes to a sequencer.
 */
export const panelHears = (input: LiveInput) => [...panels].some(p => p.hears.includes(input) && p.takes() && p.audio()?.anyOutputPatched());

/**
 * Wraps a panel's audio getter for playing notes: when the panel goes away (a sub-patch is opened, or
 * another instrument shown) with keys still down, the module lets go of them, as nothing else would.
 * hears: what the panel listens to. takes: whether it does so now.
 */
export function useLiveNotes<T extends Player>(audio: () => T | undefined, hears: readonly LiveInput[], takes = () => true): () => T | undefined {
  const latestRef = useLatest(audio), hearsRef = useLatest(hears), takesRef = useLatest(takes);
  // The module itself is kept: once the panel is going, its id may no longer lead to it
  const played = useRef<T | undefined>(undefined);
  useEffect(() => {
    const panel = { hears: hearsRef.current, audio: () => latestRef.current(), takes: () => takesRef.current() };
    panels.add(panel);
    return () => { panels.delete(panel); played.current?.release(); };
  }, [latestRef, hearsRef, takesRef]);
  return useCallback(() => {
    const m = latestRef.current();
    if (m) played.current = m;
    return m;
  }, [latestRef]);
}
