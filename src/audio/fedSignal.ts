// What comes to a module without a cable (core/songFeeds.ts), as the voltages that would do the same through its inputs. The jacks concerned are lit
// by them, and KEYS, MIDI-CV and SEQ-8, which have no such inputs, show them in virtual jacks (ui/virtualJacks.tsx).
import { noteName } from '../core/params';
import type { Played, PlayedNotes } from './playedNotes';

/** The voltage of an open gate. */
const GATE = 10;
/** The MIDI note that is 0 V on a pitch jack, unless a module says otherwise: C4. */
const ZERO_NOTE = 60;

/** The voltage an input would get now. all: every note of a chord, where volts is that of the newest. idle: it is only kept from the last note, so nothing comes in now. */
export interface FedSignal { volts: number; all?: string; idle?: boolean }

/** How strong a signal is for a light: none where nothing comes in now. */
export const strengthOf = ({ volts, idle }: FedSignal) => (idle ? 0 : Math.abs(volts));

/** A gate open or closed. */
export const gateSignal = (open: boolean): FedSignal => ({ volts: open ? GATE : 0 });

/**
 * The notes a module is given, as Gate, V/Oct and Vel at audio time t, before glides and bends; null for other jacks, and before its first note.
 * As voltages do, pitch and velocity stay after a note. zero: the note that is 0 V.
 */
export function noteSignal(notes: PlayedNotes, jack: string, t: number, zero = ZERO_NOTE): FedSignal | null {
  const last = notes.newest(t);
  if (!last || !['gate', 'voct', 'vel'].includes(jack)) return null;
  const sounding = notes.sounding(t), held = sounding.length ? sounding : [last], newest = held[held.length - 1];
  if (jack === 'gate') return { ...gateSignal(sounding.length > 0), all: sounding.length > 1 ? `${GATE} V for each of ${sounding.length} notes` : undefined };
  const volts = (n: Played) => (jack === 'voct' ? (n.pitch - zero) / 12 : n.vel * 10);
  return { volts: volts(newest), idle: !sounding.length, all: held.map(n => `${noteName(n.pitch - ZERO_NOTE)} ${voltText(volts(n), 2)}`).join(', ') + (sounding.length ? '' : ' (kept from the last note)') };
}

/** A voltage as text. */
export const voltText = (v: number, digits: number) => `${(Math.abs(v) < 0.005 ? 0 : v).toFixed(digits).replace('-', '−')} V`;
