// Parts shared by the built-in instruments: common modules and a four-voice poly section.
import type { M } from '../presetKit';

/** KEYS, the computer keyboard, with the id keys. */
export const KEYS: M = ['keys', 'keys'];
/** AUDIO, the speakers, with the id out. */
export const OUT: M = ['out', 'audio'];
/** SCOPE, with the id scope. */
export const SCOPE: M = ['scope', 'scope'];
/** MIX knob values with all four input levels at 0, to spread and then raise some. */
export const MIX0 = { l1: 0, l2: 0, l3: 0, l4: 0 };
/**
 * Four voices for a poly preset: voice i takes pitch and gate from the source's i-th pair, runs a VCO
 * (wave out) into a VCA opened by its own ADSR, and feeds MIX input i. extra adds per-voice cables.
 */
function polyVoices(src: string, pitch: (i: number) => string, gate: (i: number) => string, wave: string,
  vco: Record<string, number>, env: Record<string, number>, extra: (i: number) => string = () => ''): { mods: M[]; wires: string } {
  const mods: M[] = [], wires: string[] = [];
  for (let i = 1; i <= 4; i++) {
    const fine = [0, 0.06, -0.06, 0.1][i - 1];
    mods.push([`vco${i}`, 'vco', { ...vco, fine }], [`env${i}`, 'adsr', env], [`vca${i}`, 'vca', { level: 0.8 }]);
    wires.push(`${src}.${pitch(i)}>vco${i}.voct ${src}.${gate(i)}>env${i}.gate vco${i}.${wave}>vca${i}.in env${i}.env>vca${i}.cv vca${i}.out>mix.i${i} ${extra(i)}`);
  }
  return { mods, wires: wires.join(' ') };
}
/** KEYS' pitch and gate outputs for voice i (1–4). */
const keysPitch = (i: number) => (i === 1 ? 'voct' : 'v' + i), keysGate = (i: number) => (i === 1 ? 'gate' : 'g' + i);
/** A slow square-wave string section on four KEYS voices, its pulse width moved by an LFO. */
export const strings = polyVoices('keys', keysPitch, keysGate, 'sqr', { freq: -12, pw: 0.5, pwm: 0.55 }, { a: 0.35, d: 0.6, s: 0.85, r: 1.4 }, i => `lfo.sin>vco${i}.pw`);
/** Four plucky saw voices played from MIDI-CV. */
export const midiKeys = polyVoices('midi', i => 'v' + i, i => 'g' + i, 'saw', { freq: 0 }, { a: 0.003, d: 0.9, s: 0.25, r: 0.5 });
