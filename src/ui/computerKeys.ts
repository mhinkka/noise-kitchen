// The computer keyboard as a musical one, for KEYS and for an armed track: A–' are the white keys, W–P the
// black ones, and Z / X shift the octave.
import { useEffect } from 'react';
import { useLatest } from './hooks';

/** Computer keys → semitones above the keyboard's base C. */
export const KEYMAP: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17 };

/** The computer key that plays a number of semitones above the base, as a letter, or undefined for none. */
export function keyLabel(semitones: number): string | undefined {
  return Object.keys(KEYMAP).find(k => KEYMAP[k] === semitones)?.toUpperCase();
}

/** Calls on and off with the MIDI notes of the computer keys pressed and released; base is the note of A. */
export function useComputerKeys(base: number, on: (n: number) => void, off: (n: number) => void, shiftOctave: (d: number) => void) {
  const latestRef = useLatest({ base, on, off, shiftOctave });
  useEffect(() => {
    const pressed = new Map<string, number>();
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || t?.closest?.('input,select,textarea,[contenteditable=true]')) return; // typing in a field or code editor
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'x') { latestRef.current.shiftOctave(k === 'z' ? -1 : 1); return; }
      if (!(k in KEYMAP) || pressed.has(k)) return;
      const n = latestRef.current.base + KEYMAP[k];
      pressed.set(k, n);
      latestRef.current.on(n);
    };
    const ku = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), n = pressed.get(k);
      if (n === undefined) return;
      pressed.delete(k);
      latestRef.current.off(n);
    };
    const blur = () => { for (const n of pressed.values()) latestRef.current.off(n); pressed.clear(); };
    addEventListener('keydown', kd);
    addEventListener('keyup', ku);
    addEventListener('blur', blur);
    return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); };
  }, [latestRef]);
}
