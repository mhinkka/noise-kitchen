// Parts shared by the built-in instruments: common modules and a four-voice poly section.
import type { M } from '../presetKit';

/** KEYS, the computer keyboard, with the id keys. */
export const KEYS: M = ['keys', 'keys'];
/**
 * KEYS with its computer keyboard moved by some octaves, for low and high instruments. The oscillators stay in tune with the
 * notes, so that a MIDI file, whose notes are written where they sound, plays at its own pitch.
 */
export const KEYS_AT = (oct: number): M => ['keys', 'keys', { oct }];
/** KEYS with eight voices on its P jacks, for sounds that ring long after their key. */
export const KEYS8: M = ['keys', 'keys', { v8: 1 }];
/**
 * A last VCA, with the id vel, that makes harder notes louder: patch Vel, or P Vel for chords, into its CV. The computer
 * keyboard plays at a velocity of 0.8, so a level of 1.25 leaves its notes as loud as they came. For
 * chords it is lower, so that four notes together stay below full scale.
 */
export const touch = (level = 1.25): M => ['vel', 'vca', { level }];
/** AUDIO, the speakers, with the id out. */
export const OUT: M = ['out', 'audio'];
/** SCOPE, with the id scope. */
export const SCOPE: M = ['scope', 'scope'];
/** Cells of TRIGS lit at these steps and at no others. */
export const cells = (rows: readonly (readonly number[])[]) =>
  Object.fromEntries(rows.flatMap((on, r) => Array.from({ length: 16 }, (_, s) => [`c${r}_${s}`, on.includes(s) ? 1 : 0])));
/** MIX knob values with all four input levels at 0, to spread and then raise some. */
export const MIX0 = { l1: 0, l2: 0, l3: 0, l4: 0 };
/**
 * Four voices for a poly preset: voice i takes pitch and gate from the source's i-th pair, runs a VCO
 * (wave out) into a VCA opened by its own ADSR, and feeds MIX input i.
 */
function polyVoices(src: string, pitch: (i: number) => string, gate: (i: number) => string, wave: string,
  vco: Record<string, number>, env: Record<string, number>): { mods: M[]; wires: string } {
  const mods: M[] = [], wires: string[] = [];
  for (let i = 1; i <= 4; i++) {
    const fine = [0, 0.06, -0.06, 0.1][i - 1];
    mods.push([`vco${i}`, 'vco', { ...vco, fine }], [`env${i}`, 'adsr', env], [`vca${i}`, 'vca', { level: 0.8 }]);
    wires.push(`${src}.${pitch(i)}>vco${i}.voct ${src}.${gate(i)}>env${i}.gate vco${i}.${wave}>vca${i}.in env${i}.env>vca${i}.cv vca${i}.out>mix.i${i}`);
  }
  return { mods, wires: wires.join(' ') };
}
/** Four plucky saw voices played from MIDI-CV. */
export const midiKeys = polyVoices('midi', i => 'v' + i, i => 'g' + i, 'saw', { freq: 0 }, { a: 0.003, d: 0.9, s: 0.25, r: 0.5 });
