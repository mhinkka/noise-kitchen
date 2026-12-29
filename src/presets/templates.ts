// The templates for racks that come with the app (core/rackTemplates.ts). They are no instruments, and never listed among them.
import type { RackTemplate } from '../core/rackTemplates';
import { build } from '../presetKit';
import { KEYS, OUT } from './parts';

/** A filter, an envelope and a VCA after the oscillator, which each of the voices has. Notes come from `pitch` and `gate`. */
const voice = (pitch: string, gate: string) => ({
  mods: [['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1200, res: 0.2, cv: 0.3 }], ['env', 'adsr', { a: 0.005, d: 0.3, s: 0.6, r: 0.3 }], ['vca', 'vca', { level: 0.6 }], OUT] as Parameters<typeof build>[0],
  wires: `${pitch}>vco.voct ${gate}>env.gate vco.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>out.l`,
});
const played = voice('keys.pv', 'keys.pg'), tracked = voice('trk.pv', 'trk.pg'), stepped = voice('seq.voct', 'seq.gate');

/** The one that new instruments begin with until the user chooses another. */
export const EMPTY_TEMPLATE: RackTemplate = { name: 'Empty', mine: false, desc: 'Nothing: you add every module yourself.', patch: { modules: [], cables: [] } };

/** All of them, in the order of the menu. */
export const BUILTIN_TEMPLATES: readonly RackTemplate[] = [
  EMPTY_TEMPLATE,
  { name: 'Voice', mine: false, desc: 'KEYS plays an oscillator through a filter and a VCA, which one envelope opens. It plays chords.', patch: build([KEYS, ...played.mods], played.wires) },
  { name: 'Voice from the track', mine: false, desc: 'The same voice, played by the notes of the track through TRACK IN, which also has the clock and the chords of the song.', patch: build([['trk', 'trackin'], ...tracked.mods], tracked.wires) },
  { name: 'Sequence', mine: false, desc: 'SEQ-8 plays the voice, one note at a time, while the track has notes or a key is held.', patch: build([['seq', 'seq'], ...stepped.mods], stepped.wires) },
  { name: 'Drums', mine: false, desc: 'TRIGS plays four drums of KIT: kick, snare, and closed and open hi-hat.',
    patch: build([['beat', 'trigs'], ['kit', 'kit'], OUT], 'beat.o1>kit.kick beat.o2>kit.snare beat.o3>kit.closed beat.o4>kit.open kit.l>out.l kit.r>out.r') },
  { name: 'Effect', mine: false, desc: 'RETURN brings in what other tracks send, and AUDIO plays it. Put the effects between them. A track with it is an effect track.',
    patch: build([['ret', 'return'], OUT], 'ret.l>out.l ret.r>out.r') },
  // At full volume, so that recordings are as loud as without an instrument
  { name: 'Recording effects', mine: false, desc: 'INPUT brings in the samples and recordings on the track itself, and AUDIO plays them. Put the effects between them. INPUT’s On is for the microphone alone.',
    patch: build([['in', 'input'], ['out', 'audio', { vol: 1 }]], 'in.l>out.l in.r>out.r') },
];
