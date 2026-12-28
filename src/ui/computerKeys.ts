// The computer keyboard as a musical one, for KEYS and for an armed track: A–' are the white keys, W–P the
// black ones, and Z / X shift the octave.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useLatest } from './hooks';
import { instrumentStep } from './tracks/stepKeys';

/** Computer keys → semitones above the keyboard's base C. */
export const KEYMAP: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17 };

/** The computer key that plays a number of semitones above the base, as a letter, or undefined for none. */
export function keyLabel(semitones: number): string | undefined {
  return Object.keys(KEYMAP).find(k => KEYMAP[k] === semitones)?.toUpperCase();
}

/** Who plays the notes of the computer keys. base: the note of A; plays: whether it is heard now; trackId: the track it plays, or the one on the rack if left out. */
export interface KeysUser { base: number; plays(): boolean; trackId?: string }

/** All who listen to the computer keys now, so that what they play can be shown elsewhere (an Observer). */
export class KeysUsers {
  private readonly users = new Set<KeysUser>();
  private readonly listeners = new Set<() => void>();

  /** Adds one. Returns a function that takes it away. */
  add(user: KeysUser): () => void {
    this.users.add(user);
    this.changed();
    return () => { this.users.delete(user); this.changed(); };
  }

  /** The notes of A for those who play a track, which is the one on the rack. */
  bases(trackId: string): number[] {
    return [...new Set([...this.users].filter(u => (u.trackId ?? trackId) === trackId && u.plays()).map(u => u.base))].sort((a, b) => a - b);
  }

  /** Calls cb when they change. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };

  private changed() { this.listeners.forEach(cb => cb()); }
}

const users = new KeysUsers();

/** The computer key that plays each note, as a letter, for keyboards whose A plays these notes. */
export const keyLabels = (bases: readonly number[]): ReadonlyMap<number, string> =>
  new Map([...bases].reverse().flatMap(base => Object.entries(KEYMAP).map(([k, up]) => [base + up, k.toUpperCase()] as const)));

/** The computer key that plays each note of a track now: the one on the rack. */
export function useKeyLabels(trackId: string): ReadonlyMap<number, string> {
  const bases = useSyncExternalStore(users.subscribe, () => users.bases(trackId).join());
  return useMemo(() => keyLabels(bases ? bases.split(',').map(Number) : []), [bases]);
}

/** Calls on and off with the MIDI notes of the computer keys pressed and released; base is the note of A. plays, trackId: see KeysUser. */
export function useComputerKeys(base: number, on: (n: number) => void, off: (n: number) => void, shiftOctave: (d: number) => void, plays: () => boolean, trackId?: string) {
  const latestRef = useLatest({ base, on, off, shiftOctave, plays });
  useEffect(() => users.add({ base, plays: () => latestRef.current.plays(), trackId }), [base, trackId, latestRef]);
  useEffect(() => {
    const pressed = new Map<string, number>();
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || t?.closest?.('input,select,textarea,[contenteditable=true]')) return; // typing in a field or code editor
      if (instrumentStep(e)) return; // Shift+, types ; on some keyboards, which is a note without it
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
