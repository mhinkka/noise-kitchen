// The rules of an arpeggio: which notes are in the chord held, and in what order they are played.

/** The orders to choose from, in the order of ARP's Mode knob. */
export const ARP_MODES = ['Up', 'Down', 'Up-down', 'As played', 'Random'] as const;
/** One of the orders. */
export type ArpMode = typeof ARP_MODES[number];

/** The pitches of a chord (in volts, an octave each, in the order played) as one round of an arpeggio over some octaves. Random has no order: pick from the round. */
export function arpRound(chord: readonly number[], mode: ArpMode, octaves: number): number[] {
  const round = Array.from({ length: octaves }, (_, o) => chord.map(v => v + o)).flat();
  if (mode === 'As played' || mode === 'Random') return round;
  const up = round.sort((a, b) => a - b); // all at once, as a chord may be wider than an octave
  if (mode === 'Down') return up.reverse();
  return mode === 'Up' ? up : [...up, ...up.slice(1, -1).reverse()]; // without playing the top and bottom twice
}

/** A note of a chord. key: what plays it, such as a voice of a cable; voice: which voice, on a polyphonic one; on and off: when it starts and ends; chord: which chord it is in, counted. */
export interface ChordNote { key: string; voice?: number; on: number; off: number; volts?: number; chord: number }

/** Times closer than this are the same moment, in seconds. */
const HAIR = 1e-4;

/**
 * The keys pressed and let go, told a little ahead of time, and the chord they make at any moment. A chord begins with
 * a key pressed while no other is down. When held, it stays after its keys are let go, until the next one begins.
 */
export class ChordKeys {
  private notes: ChordNote[] = [];
  private chord = 0;

  /** A key goes down at time t. */
  press(key: string, voice: number | undefined, t: number) {
    this.release(key, t);
    if (!this.notes.some(n => n.on <= t + HAIR && n.off > t + HAIR)) this.chord++;
    this.notes.push({ key, voice, on: t, off: Infinity, chord: this.chord });
    // Chords long over are not needed, but the one before this may still sound
    this.notes = this.notes.filter(n => n.chord >= this.chord - 1 || n.off > t);
  }

  /** A key is let go at time t. */
  release(key: string, t: number) {
    for (const n of this.notes) if (n.key === key && n.off > t) n.off = Math.max(n.on, t);
  }

  /** The notes of the chord at time t, in the order they were pressed. */
  at(t: number, hold: boolean): ChordNote[] {
    const begun = this.notes.filter(n => n.on <= t + HAIR);
    if (!hold) return begun.filter(n => n.off > t + HAIR);
    const last = begun.reduce((c, n) => Math.max(c, n.chord), 0);
    return begun.filter(n => n.chord === last);
  }

  /** Forgets every key that has been let go, as when the song stops. */
  forget() { this.notes = this.notes.filter(n => n.off === Infinity); }
}
