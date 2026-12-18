// Preset instruments, built with a compact wiring notation.
import { buildPatch, makeModule, sanitize, tutorialPatch } from './core/patch';
import { editSub, makeSub, type SubPort } from './core/subpatch';
import type { ModType, Patch } from './core/types';

/** A ready-made instrument in the Instrument menu. category: its musical role, independent of the modules it uses. */
export interface Preset { name: string; category: Category; desc: string; patch: Patch }

/** Musical categories of the presets. The menu lists the first one first and the rest alphabetically. */
export const CATEGORIES = ['Getting started', 'Bass', 'Leads', 'Keys & plucks', 'Pads & strings', 'Brass & wind', 'Drums & percussion',
  'Sequences & arpeggios', 'Bands & grooves', 'Generative', 'Effects & textures'] as const;
export type Category = typeof CATEGORIES[number];

type M = [id: string, type: ModType, params?: Record<string, number>, sample?: string];

/** Builds a patch from module specs and a wiring list such as "keys.gate>env.gate vco.saw>vcf.in". */
function build(mods: M[], wires: string): Patch {
  const modules = mods.map(([id, t, p, smp]) => (smp ? { ...makeModule(t, id, p), sample: smp } : makeModule(t, id, p)));
  const tuples = wires.trim().split(/\s+/).map((w, i): [string, string, string, string, number] => {
    const [a, b] = w.split('>');
    const [fm, fp] = a.split('.'), [tm, tp] = b.split('.');
    return [fm, fp, tm, tp, i];
  });
  const { cables } = buildPatch(modules, tuples);
  const p = sanitize({ modules, cables })!;
  if (p.cables.length !== cables.length) console.warn('Preset has invalid cables:', wires);
  return p;
}

/**
 * Wraps modules ids of p into sub-patch id, as Ctrl+G does, then names it, relabels its jacks
 * (labels maps a default label to a new one) and shows knobs [module, param, label] on its panel.
 * A knob of a sub-patch inside is [subId, 'k1', label].
 */
function wrap(p: Patch, ids: string[], id: string, name: string, knobs: [string, string, string][], labels: Record<string, string> = {}): Patch {
  const made = makeSub(p, ids, name, id);
  const s = made.modules.find(m => m.id === id)!.sub!;
  const relabel = (xs: SubPort[]) => xs.map(x => ({ ...x, label: labels[x.label] ?? x.label }));
  return editSub(made, id, {
    name, ins: relabel(s.ins), outs: relabel(s.outs),
    knobs: knobs.map(([m, p, label], i) => ({ id: `k${i + 1}`, m, p, label })),
  });
}

/** A mono synth voice to wrap: VCO wave into VCF and VCA, both opened by one ADSR. Ids start with pre. */
function voice(pre: string, wave: string, vco: Record<string, number>, vcf: Record<string, number>, env: Record<string, number>, level: number) {
  return {
    mods: [[`${pre}vco`, 'vco', vco], [`${pre}vcf`, 'vcf', vcf], [`${pre}env`, 'adsr', env], [`${pre}vca`, 'vca', { level }]] as M[],
    wires: `${pre}vco.${wave}>${pre}vcf.in ${pre}vcf.lpf>${pre}vca.in ${pre}env.env>${pre}vca.cv ${pre}env.env>${pre}vcf.cutoff`,
    ids: [`${pre}vco`, `${pre}vcf`, `${pre}env`, `${pre}vca`],
  };
}
/** The knobs a wrapped voice shows. */
const voiceKnobs = (pre: string): [string, string, string][] =>
  [[`${pre}vcf`, 'cutoff', 'Cutoff'], [`${pre}vcf`, 'res', 'Res'], [`${pre}env`, 'd', 'Decay'], [`${pre}vca`, 'level', 'Level']];
const PENTA = { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }; // A minor pentatonic

/**
 * The sub-patch band: a full band whose rack shows only seven modules. DRUMS, BASS, LEAD and FX are
 * sub-patches; BASS and LEAD each hold a VOICE sub-patch of their own.
 */
function subPatchBand(): Patch {
  const bv = voice('b', 'saw', { freq: -24 }, { cutoff: 380, res: 0.35, cv: 0.4, drive: 0.25 }, { a: 0.003, d: 0.22, s: 0.35, r: 0.12 }, 0.75);
  const lv = voice('l', 'sqr', { pw: 0.3 }, { cutoff: 1400, res: 0.3, cv: 0.35 }, { a: 0.002, d: 0.18, s: 0, r: 0.2 }, 0.5);
  let p = build(
    [['clock', 'clock', { bpm: 112 }],
      ['eu', 'euclid', { len3: 16, hits3: 11 }], ['kick', 'kick', { decay: 0.5 }], ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.9 }],
      ['hat', 'hat', { decay: 0.05 }], ['dmix', 'mix', { l1: 1, l2: 0.6, l3: 0.35, l4: 0, master: 0.9 }],
      ['bt', 'turing', { len: 8, change: 0, range: 1 }], ['bq', 'quant', PENTA], ...bv.mods,
      ['lt', 'turing', { len: 16, change: 0.08, range: 1.5 }], ['lq', 'quant', { ...PENTA, offset: 0 }], ...lv.mods,
      ['bus', 'mix', { l1: 0.9, l2: 0.8, l3: 0.6, l4: 0.5, master: 0.8 }], ['echo', 'ddl', { mode: 1, fb: 0.4, mix: 1 }],
      ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.55 }], OUT, SCOPE],
    `clock.x4>eu.clk eu.out1>kick.trig eu.out2>clap.trig eu.out3>hat.trig kick.out>dmix.i1 clap.out>dmix.i2 hat.out>dmix.i3
     clock.x2>bt.clk bt.cv>bq.in bq.out>bvco.voct clock.x2>benv.gate ${bv.wires}
     clock.x4>lt.clk lt.cv>lq.in lq.out>lvco.voct lt.gate>lenv.gate ${lv.wires}
     dmix.out>bus.i1 bvca.out>bus.i2 lvca.out>bus.i3 lvca.out>echo.inl clock.x1>echo.sync echo.outl>bus.i4
     bus.out>plate.l plate.l>out.l plate.r>out.r bus.out>scope.ch1 lt.cv>scope.ch2`);
  // Innermost first: each voice, then the parts holding them, then the drums and the effects
  p = wrap(p, bv.ids, 'bvoice', 'VOICE', voiceKnobs('b'), { Saw: 'Out', LPF: 'Out' });
  p = wrap(p, lv.ids, 'lvoice', 'VOICE', voiceKnobs('l'), { LPF: 'Out' });
  p = wrap(p, ['bt', 'bq', 'bvoice'], 'bass', 'BASS',
    [['bt', 'change', 'Change'], ['bt', 'len', 'Length'], ['bvoice', 'k1', 'Cutoff'], ['bvoice', 'k3', 'Decay']], { Clk: 'Clock' });
  p = wrap(p, ['lt', 'lq', 'lvoice'], 'lead', 'LEAD',
    [['lt', 'change', 'Change'], ['lt', 'len', 'Length'], ['lt', 'range', 'Range'], ['lvoice', 'k1', 'Cutoff'], ['lvoice', 'k2', 'Res'], ['lvoice', 'k3', 'Decay']],
    { Clk: 'Clock', CV: 'Melody' });
  p = wrap(p, ['eu', 'kick', 'clap', 'hat', 'dmix'], 'drums', 'DRUMS',
    [['eu', 'hits1', 'Kicks'], ['eu', 'hits3', 'Hats'], ['eu', 'rot2', 'Clap shift'], ['kick', 'decay', 'Kick decay'], ['clap', 'tune', 'Clap tune'], ['hat', 'decay', 'Hat decay']],
    { Clk: 'Clock' });
  p = wrap(p, ['bus', 'echo', 'plate'], 'fx', 'FX', [['bus', 'l1', 'Drums'], ['bus', 'l2', 'Bass'], ['bus', 'l3', 'Lead'], ['bus', 'l4', 'Echo'],
    ['echo', 'fb', 'Echo FB'], ['plate', 'wet', 'Reverb']], { 'In 1': 'Drums', 'In 2': 'Bass', 'In 3': 'Lead', Sync: 'Clock', Out: 'Mono' });
  return p;
}

const KEYS: M = ['keys', 'keys'];
const OUT: M = ['out', 'audio'];
const SCOPE: M = ['scope', 'scope'];
const MIX0 = { l1: 0, l2: 0, l3: 0, l4: 0 };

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
const keysPitch = (i: number) => (i === 1 ? 'voct' : 'v' + i), keysGate = (i: number) => (i === 1 ? 'gate' : 'g' + i);
const strings = polyVoices('keys', keysPitch, keysGate, 'sqr', { freq: -12, pw: 0.5, pwm: 0.55 }, { a: 0.35, d: 0.6, s: 0.85, r: 1.4 }, i => `lfo.sin>vco${i}.pw`);
const midiKeys = polyVoices('midi', i => 'v' + i, i => 'g' + i, 'saw', { freq: 0 }, { a: 0.003, d: 0.9, s: 0.25, r: 0.5 });

/** Every preset, grouped by the group field in the menu. */
export const PRESETS: Preset[] = [
  {
    name: 'Basic voice', category: 'Getting started',
    desc: 'The five-step tutorial patch: saw, low-pass filter swept by the envelope, VCA.',
    patch: tutorialPatch(true),
  },
  {
    name: 'First notes', category: 'Getting started',
    desc: 'The smallest playable instrument: KEYS sets the VCO pitch, and its Gate opens the VCA while a key is held. Play with your computer keyboard (A to \', sharps on W E T Y U O P), then try moving the VCO\'s cable from Saw to Sin, Tri or Sqr to hear the other waveforms.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vca', 'vca', { level: 0.8 }], OUT, SCOPE],
      `keys.voct>vco.voct keys.gate>vca.cv vco.saw>vca.in vca.out>out.l vca.out>scope.ch1`),
  },
  {
    name: 'First sequence', category: 'Getting started',
    desc: 'A voice that plays itself. Press Run on SEQ-8: each step sends a pitch to the VCO and a gate to the ADSR, whose envelope shapes the VCA. Turn the step knobs to write a melody, switch step gates off for rests, and try ADSR Decay and Sustain to go from plucky to smooth.',
    patch: build(
      [['seq', 'seq', { bpm: 110, len: 0.4 }], ['vco', 'vco'], ['env', 'adsr', { a: 0.005, d: 0.25, s: 0.3, r: 0.2 }], ['vca', 'vca', { level: 1 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate vco.tri>vca.in env.env>vca.cv vca.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'House band', category: 'Bands & grooves',
    desc: 'Drums, bass and chords from two chained SEQ-3x8s. The first plays a house beat (KICK on steps 1 and 5, a SNARE tuned as a clap on 5, open HAT on the off-beats) and a bass line. Its Reset output, once per pattern, clocks the second, which steps through Am7, Dm7 and Em7 on a MACRO Chord voice. The second sequencer\'s CV 1 is also added to the bass line in a MIX, so the bass follows the chords. Everything meets in MIX-8, with a synced DDL-2 ping-pong on send A and PLATE on send B. Press Run on the first SEQ-3x8: it starts the second one too.',
    patch: build(
      [['drums', 'seq3', { bpm: 122, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.2917, a5: 0, a6: 0.4167, a7: 0.5, t0: 0, t1: 0, t2: 1, t3: 0, t4: 0, t5: 0, t6: 1, t7: 0 }],
        ['chords', 'seq3', { a0: 0.375, a1: 0.375, a2: 0.0833, a3: 0.0833, a4: 0.1667, a5: 0.1667, a6: 0.0833, a7: 0.0833 }],
        ['kick', 'kick'],
        ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.95 }],
        ['hat', 'hat', { decay: 0.25 }],
        ['root', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }], ['bass', 'vco', { freq: -36 }],
        ['bassf', 'vcf', { cutoff: 160, res: 0.45, cv: 0.35, drive: 0.3 }], ['bassenv', 'adsr', { a: 0.002, d: 0.16, s: 0.2, r: 0.06 }], ['bassamp', 'vca'],
        ['keys', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.35, morph: 0.4, decay: 0.8, color: 0.5 }],
        ['mixer', 'mix8', { lvl1: 0.9, lvl2: 0.6, pan2: 0.1, a2: 0.15, b2: 0.35, lvl3: 0.5, pan3: 0.4, lvl4: 0.6, lvl5: 0.85, pan5: -0.2, a5: 0.35, b5: 0.45, master: 0.5 }],
        ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.45, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `drums.run>chords.run drums.reset>chords.clk
       drums.s0>kick.trig drums.s4>kick.trig drums.s4>clap.trig drums.trig>hat.trig
       drums.cv1>root.i1 chords.cv1>root.i2 root.out>bass.voct drums.clk>bassenv.gate bass.saw>bassf.in bassf.lpf>bassamp.in
       bassenv.env>bassamp.cv bassenv.env>bassf.cutoff
       chords.cv1>keys.voct chords.trig>keys.trig
       kick.out>mixer.l1 clap.out>mixer.l2 hat.out>mixer.l3 bassamp.out>mixer.l4 keys.out>mixer.l5
       drums.clk>echo.sync mixer.sal>echo.inl echo.outl>mixer.ral echo.outr>mixer.rar
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Sub-patch band', category: 'Bands & grooves',
    desc: 'A whole band in seven modules, made of sub-patches. Press Run on CLOCK. DRUMS holds a EUCLID with KICK, clap and HAT; BASS and LEAD each hold a TURING looper, a QUANT in A minor pentatonic and a VOICE sub-patch of their own (VCO, VCF, ADSR, VCA); FX holds the mixer, a synced ping-pong echo on the lead and a PLATE. Each shows only its main knobs: try Kicks and Hats on DRUMS, Change on LEAD to let the melody wander, and the levels on FX. Choose Ungroup in a module\'s menu (Ctrl+Shift+G) to see and change what is inside, and Ctrl+G to wrap it again.',
    patch: subPatchBand(),
  },
  {
    name: 'Transposed sequence', category: 'Bass',
    desc: 'A MIX used for voltages rather than sound: it adds KEYS V/Oct to SEQ-8\'s V/Oct, so the bass line keeps playing while each key you press moves it to a new root. C plays it as written. Press Run, then play a slow line of single keys.',
    patch: build(
      [KEYS, ['seq', 'seq', { bpm: 116, len: 0.35, p0: 0, p1: 0, p2: 12, p3: 0, p4: 7, p5: 0, p6: 10, p7: 12, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }], ['vco', 'vco', { freq: -24 }],
        ['vcf', 'vcf', { cutoff: 220, res: 0.55, cv: 0.45, drive: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.25, r: 0.1 }], ['vca', 'vca'],
        ['dly', 'delay', { time: 0.39, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>add.i1 seq.voct>add.i2 add.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l
       seq.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 add.out>scope.ch2`),
  },
  {
    name: 'Stumbling sequencer', category: 'Generative',
    desc: 'An LFO clock passes through COIN before it reaches SEQ-3x8\'s Clk input, so about one beat in five is held back and the melody stumbles; each skipped beat plays a hi-hat instead. A slow LFO square on the Steps input switches the pattern between 4 and 8 steps. CV 2 and CV 3 move MACRO\'s Timbre and Morph. Press Run on SEQ-3x8, then turn Prob 1 on COIN.',
    patch: build(
      [['clock', 'lfo', { rate: 8, amp: 1 }], ['coin', 'coin', { prob1: 0.2 }], ['bars', 'lfo', { rate: 0.12, amp: 0.5, ofst: 1 }],
        ['seq', 'seq3', { steps: 4, thru: 1, a0: 0, a1: 0.125, a2: 0.2917, a3: 0.4167, a4: 0.5, a5: 0.625, a6: 0.2917, a7: 0.7917,
          b0: 0.3, b1: 0.6, b2: 0.2, b3: 0.9, b4: 0.5, b5: 1, b6: 0.4, b7: 0.7, c0: 0.8, c1: 0.4, c2: 0.6, c3: 0.2, c4: 1, c5: 0.3, c6: 0.7, c7: 0.5 }],
        ['osc', 'macro', { model: 0, freq: -12, harm: 0.3, timbre: 0.25, morph: 0.4, tcv: 0.8, mcv: 0.6, decay: 0.4, color: 0.7 }],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.35 }],
        ['dly', 'delay', { time: 0.375, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `clock.sqr>coin.in1 coin.a1>seq.clk coin.b1>hat.trig bars.sqr>seq.steps
       seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig osc.out>mix.i1 hat.out>mix.i2
       mix.out>dly.in dly.out>out.l coin.a1>scope.ch1 seq.steps>scope.ch2`),
  },
  {
    name: 'Beat repeat', category: 'Bands & grooves',
    desc: 'A plucked MACRO string line with a kick, through DDL-2 synced to the SEQ-3x8 clock at ×2 (a 32nd note). The gate outputs of steps 7 and 8 hold DDL-2\'s Loop input and, through Mix CV, turn it fully wet, so at the end of every pattern the last fragment repeats as a stutter roll, like a beat-repeat effect. Press Run, then try other ratios with DDL-2\'s Time knob, or move the Loop cables to other steps.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, a0: 0.5, a1: 0.2917, a2: 0.4167, a3: 0.625, a4: 0.5, a5: 0.7917, a6: 0.4167, a7: 0.2917 }],
        ['osc', 'macro', { model: 11, harm: 0.2, timbre: 0.55, morph: 0.55 }], ['kick', 'kick'],
        ['mix', 'mix', { ...MIX0, l1: 0.75, l2: 0.8 }],
        ['echo', 'ddl', { mode: 2, time: 0.4444, fb: 0.25, mix: 0.35, mixa: 0.65 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.25, size: 0.4, decay: 0.45 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.trig>osc.trig seq.s0>kick.trig seq.s4>kick.trig osc.out>mix.i1 kick.out>mix.i2
       mix.out>echo.inl seq.clk>echo.sync seq.s6>echo.loop seq.s7>echo.loop seq.s6>echo.mix seq.s7>echo.mix
       echo.outl>plate.l plate.l>out.l plate.r>out.r echo.outl>scope.ch1 seq.s6>scope.ch2`),
  },
  {
    name: 'Generative bells', category: 'Generative',
    desc: 'A piece that plays itself. Two slow LFOs at unrelated rates are added in a MIX and QUANT turns their sum into A minor pentatonic notes for a MACRO Modal bell. COIN decides on each tick of a clock LFO whether the bell is struck. A second, slower clock on COIN\'s channel 2, in latch mode, now and then holds PLATE\'s Freeze open, so a chord of bells hangs in the air while new ones ring over it. Turn the Prob knobs for more or fewer notes.',
    patch: build(
      [['lfo1', 'lfo', { rate: 0.07, amp: 0.35 }], ['lfo2', 'lfo', { rate: 0.19, amp: 0.2 }], ['tick', 'lfo', { rate: 3, amp: 1 }], ['slow', 'lfo', { rate: 0.15, amp: 1 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { n1: 0, n3: 0, n5: 0, n6: 0, n8: 0, n10: 0, n11: 0 }],
        ['coin', 'coin', { prob1: 0.6, prob2: 0.35, lat2: 1 }],
        ['osc', 'macro', { model: 12, harm: 0.35, timbre: 0.55, morph: 0.6 }],
        ['plate', 'plate', { dry: 0.55, wet: 0.4, size: 0.75, decay: 0.62, predelay: 0.04, mspeed: 0.3, mdepth: 0.6 }], OUT, SCOPE],
      `lfo1.tri>add.i1 lfo2.sin>add.i2 add.out>quant.in quant.out>osc.voct tick.sqr>coin.in1 coin.a1>osc.trig
       slow.sqr>coin.in2 coin.b2>plate.freeze osc.out>plate.l plate.l>out.l plate.r>out.r quant.out>scope.ch1 coin.b2>scope.ch2`),
  },
  {
    name: 'Growl cascade', category: 'Bass',
    desc: 'An LFO running at audio rate (55 Hz) goes through ATTEN into the filter cutoff, so the filter opens and closes 55 times a second and the bass growls; ATTEN sets how hard. Then DDL-2 in Cascade mode gives two rhythms of echo at once: Out L carries the first delay and Out R the second one inside its feedback loop. Play low notes and turn ATTEN\'s Atten 1 and the LFO Rate.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -24 }], ['vco2', 'vco', { freq: -24, fine: 0.1 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.5 }],
        ['growl', 'lfo', { rate: 55, amp: 1 }], ['atten', 'atten', { att1: 0.6 }],
        ['vcf', 'vcf', { cutoff: 380, res: 0.5, cv: 0.35, drive: 0.5 }], ['env', 'adsr', { a: 0.005, d: 0.4, s: 0.6, r: 0.25 }], ['vca', 'vca'],
        ['echo', 'ddl', { mode: 3, time: 0.6, tr: -0.12, fb: 0.4, mix: 0.4 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.sqr>mix.i2 mix.out>vcf.in
       growl.tri>atten.in1 atten.out1>vcf.cutoff keys.gate>env.gate env.env>vcf.cutoff env.env>vca.cv vcf.lpf>vca.in
       vca.out>echo.inl echo.outl>out.l echo.outr>out.r vca.out>scope.ch1 atten.out1>scope.ch2`),
  },
  {
    name: 'Fat bass', category: 'Bass',
    desc: 'Saw and square two octaves down, slightly detuned, through a resonant filter with a snappy envelope.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -24 }], ['vco2', 'vco', { freq: -24, fine: 0.1 }], ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.55 }],
        ['vcf', 'vcf', { cutoff: 160, res: 0.45, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.25, s: 0.35, r: 0.12 }], ['vca', 'vca'], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.sqr>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>out.l
       keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Plucked string', category: 'Keys & plucks',
    desc: 'Harp-like pluck: a bright saw that the envelope closes quickly, with no sustain and a short echo.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 180, res: 0.3, cv: 0.7 }], ['env', 'adsr', { a: 0.001, d: 0.7, s: 0, r: 0.7 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Drawbar organ', category: 'Keys & plucks',
    desc: 'Three sine oscillators at the fundamental, octave and twelfth with a touch of square, gated on and off like an organ.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['vco3', 'vco', { freq: 19.02 }],
        ['mix', 'mix', { l1: 0.8, l2: 0.12, l3: 0.55, l4: 0.35, master: 0.7 }], ['env', 'adsr', { a: 0.005, d: 0.05, s: 1, r: 0.06 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.12, fb: 0.15, mix: 0.12 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.voct>vco3.voct vco1.sin>mix.i1 vco1.sqr>mix.i2 vco2.sin>mix.i3 vco3.sin>mix.i4
       mix.out>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate env.env>vca.cv vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Electric bell', category: 'Keys & plucks',
    desc: 'FM tone: a sine modulator at a 3.5 ratio bends a sine carrier into a metallic bell that rings out.',
    patch: build(
      [KEYS, ['mod', 'vco', { freq: 21.69 }], ['car', 'vco', { fm: 0.3 }], ['env', 'adsr', { a: 0.002, d: 2, s: 0, r: 1.5 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.45, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>mod.voct keys.voct>car.voct mod.sin>car.fm car.sin>vca.in vca.out>dly.in dly.out>out.l
       keys.gate>env.gate env.env>vca.cv vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Brass section', category: 'Brass & wind',
    desc: 'Two detuned saws with a slow filter swell on each note and gentle vibrato from the LFO.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -12, fm: 0.05 }], ['vco2', 'vco', { freq: -12, fine: 0.08, fm: 0.05 }], ['lfo', 'lfo', { rate: 5.5, amp: 0.05 }],
        ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.7 }], ['vcf', 'vcf', { cutoff: 350, res: 0.12, cv: 0.55 }],
        ['env', 'adsr', { a: 0.07, d: 0.5, s: 0.7, r: 0.22 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.28, fb: 0.2, mix: 0.15 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct lfo.sin>vco1.fm lfo.sin>vco2.fm vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in
       vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'String pad', category: 'Pads & strings',
    desc: 'Wide detuned saws that fade in slowly and linger, with vibrato and a long echo tail.',
    patch: build(
      [KEYS, ['vco1', 'vco', { fine: -0.12, fm: 0.05 }], ['vco2', 'vco', { fine: 0.12, fm: 0.05 }], ['lfo', 'lfo', { rate: 4.8, amp: 0.06 }],
        ['mix', 'mix', { ...MIX0, l1: 0.65, l2: 0.65 }], ['vcf', 'vcf', { cutoff: 2200, res: 0.08, cv: 0.12 }],
        ['env', 'adsr', { a: 0.7, d: 1.2, s: 0.85, r: 1.6 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.42, fb: 0.5, mix: 0.35 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct lfo.tri>vco1.fm lfo.tri>vco2.fm vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in
       vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Flute', category: 'Brass & wind',
    desc: 'A soft triangle an octave up with a little breath noise, a gentle attack and delayed vibrato feel.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: 12, fm: 0.06 }], ['lfo', 'lfo', { rate: 5.2, amp: 0.08 }], ['noise', 'noise', { level: 0.5 }],
        ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.06 }], ['vcf', 'vcf', { cutoff: 2600, res: 0.05, cv: 0.15 }],
        ['env', 'adsr', { a: 0.09, d: 0.2, s: 0.8, r: 0.18 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.32, fb: 0.25, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct lfo.sin>vco.fm vco.tri>mix.i1 noise.pink>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l
       keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Acid sequence', category: 'Bass',
    desc: 'A squelchy, high-resonance bass line driven by SEQ-8. Press Run, then turn Cutoff, Res and Drive as it plays.',
    patch: build(
      [['seq', 'seq', { bpm: 128, len: 0.4, p0: 0, p1: 0, p2: 12, p3: 0, p4: 3, p5: 0, p6: 10, p7: 7, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.75, cv: 0.5 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.1, r: 0.1 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.35, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `seq.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l seq.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Trance gate', category: 'Leads',
    desc: 'Hold a key and the chord-like detuned saws pulse in sixteenths: LFO Sqr gates the pulse envelope, which opens the filter and a first VCA. A second envelope from KEYS lets the pulses through only while a key is down. Turn LFO Rate to change the speed.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['vco3', 'vco', { freq: 7 }], ['mix', 'mix', { ...MIX0, l1: 0.55, l2: 0.55, l3: 0.4 }],
        ['vcf', 'vcf', { cutoff: 500, res: 0.35, cv: 0.45 }], ['lfo', 'lfo', { rate: 6, amp: 1 }],
        ['pulse', 'adsr', { a: 0.002, d: 0.1, s: 0.15, r: 0.04 }], ['hold', 'adsr', { a: 0.01, d: 0.1, s: 1, r: 0.35 }],
        ['vca1', 'vca'], ['vca2', 'vca'], ['dly', 'delay', { time: 0.333, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.voct>vco3.voct vco1.saw>mix.i1 vco2.saw>mix.i2 vco3.saw>mix.i3 mix.out>vcf.in
       vcf.lpf>vca1.in vca1.out>vca2.in vca2.out>dly.in dly.out>out.l
       lfo.sqr>pulse.gate pulse.env>vca1.cv pulse.env>vcf.cutoff keys.gate>hold.gate hold.env>vca2.cv
       vca2.out>scope.ch1 pulse.env>scope.ch2`),
  },
  {
    name: 'Plate shimmer', category: 'Pads & strings',
    desc: 'A soft two-oscillator pad with a slow attack, washed through a large, gently moving PLATE reverb in stereo. Play a chord and press Freeze on PLATE to hold it, then play over it.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12, fine: 0.08 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.35 }],
        ['vcf', 'vcf', { cutoff: 1400, res: 0.15, cv: 0.2 }], ['env', 'adsr', { a: 0.35, d: 0.8, s: 0.7, r: 1.2 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.7, wet: 0.65, size: 0.8, decay: 0.7, predelay: 0.03, vhigh: 5000, inlow: 80, mspeed: 0.4, mdepth: 0.7 }],
        OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.tri>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>plate.l
       plate.l>out.l plate.r>out.r keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff plate.l>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Macro chords', category: 'Pads & strings',
    desc: 'MACRO in its Chord model plays a minor seventh chord from every key, with a slow LFO morphing the wave, through a VCA and the PLATE reverb in stereo. Turn Harmonics to change the chord and Timbre for its inversion.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 6, harm: 0.4, timbre: 0.3, morph: 0.55, mcv: 0.5 }], ['lfo', 'lfo', { rate: 0.12, amp: 0.8 }],
        ['env', 'adsr', { a: 0.25, d: 0.6, s: 0.8, r: 1.2 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.6, wet: 0.45, size: 0.7, decay: 0.65, vhigh: 6000 }], OUT, SCOPE],
      `keys.voct>osc.voct lfo.tri>osc.morph osc.out>vca.in keys.gate>env.gate env.env>vca.cv vca.out>plate.l
       plate.l>out.l plate.r>out.r vca.out>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Macro pluck', category: 'Keys & plucks',
    desc: 'MACRO\'s String model: every key plucks a string, with a little stiffness for a metallic edge and a stereo echo from the two outputs. Morph sets how long it rings.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 11, harm: 0.15, timbre: 0.55, morph: 0.75 }],
        ['dlyl', 'delay', { time: 0.28, fb: 0.35, mix: 0.3 }], ['dlyr', 'delay', { time: 0.42, fb: 0.35, mix: 0.3 }], OUT, SCOPE],
      `keys.voct>osc.voct keys.gate>osc.trig osc.out>dlyl.in osc.aux>dlyr.in dlyl.out>out.l dlyr.out>out.r osc.out>scope.ch1`),
  },
  {
    name: 'Vowel lead', category: 'Leads',
    desc: 'MACRO\'s Vowel model sings through A-E-I-O-U as an LFO sweeps Timbre, shaped by an ADSR and echoed. Turn Harmonics for a smaller or larger voice.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 7, harm: 0.45, timbre: 0.5, morph: 0.1, tcv: 0.9 }], ['lfo', 'lfo', { rate: 0.6, amp: 0.8 }],
        ['env', 'adsr', { a: 0.04, d: 0.3, s: 0.85, r: 0.35 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.36, fb: 0.3, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>osc.voct lfo.tri>osc.timbre osc.out>vca.in keys.gate>env.gate env.env>vca.cv vca.out>dly.in dly.out>out.l
       vca.out>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'FM bell sequence', category: 'Sequences & arpeggios',
    desc: 'SEQ-8 plays MACRO\'s FM model through its built-in low-pass gate: each step strikes a soft bell that rings into the PLATE reverb. Press Run, then turn Timbre for a brighter strike.',
    patch: build(
      [['seq', 'seq', { bpm: 100, len: 0.3, p0: 12, p1: 19, p2: 15, p3: 22, p4: 12, p5: 24, p6: 19, p7: 17, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 0, g6: 1, g7: 1 }],
        ['osc', 'macro', { model: 2, freq: -12, harm: 0.33, timbre: 0.4, morph: 0.15, decay: 0.45, color: 0.7 }],
        ['plate', 'plate', { dry: 0.45, wet: 0.35, size: 0.6, decay: 0.6, predelay: 0.02 }], OUT, SCOPE],
      `seq.voct>osc.voct seq.gate>osc.trig osc.out>plate.l plate.l>out.l plate.r>out.r osc.out>scope.ch1`),
  },
  {
    name: 'Drum grid beat', category: 'Drums & percussion',
    desc: 'The easiest way to make a beat. TRIGS is a drum machine grid: each row plays one drum, each column is a sixteenth note. Press Run on TRIGS, then click cells to light or clear them, or drag along a row to paint. Row 1 is KICK, row 2 SNARE, row 3 the closed HAT and row 4 an open HAT. Turn Swing up for a shuffle.',
    patch: build(
      [['grid', 'trigs', { bpm: 100, swing: 0.25, c1_14: 1, c3_6: 1, c3_14: 1, c2_6: 0, c2_14: 0, c0_10: 1 }],
        ['kick', 'kick'], ['snare', 'snare'], ['hat', 'hat'], ['open', 'hat', { decay: 0.4, tune: 0.9 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.7, l3: 0.45, l4: 0.35, master: 0.8 }], OUT, SCOPE],
      `grid.o1>kick.trig grid.o2>snare.trig grid.o3>hat.trig grid.o4>open.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 open.out>mix.i4 mix.out>out.l grid.o1>scope.ch1 mix.out>scope.ch2`),
  },
  {
    name: 'Macro drums', category: 'Drums & percussion',
    desc: 'One MACRO plays kick, snare and hi-hat: SEQ-8\'s pitch row drives the Model input, so each step picks a drum (0 = kick, 7 = snare, 15 and up = hat) and its gate strikes it. Press Run, then edit the steps to make your own beat.',
    patch: build(
      [['seq', 'seq', { bpm: 112, len: 0.2, p0: 0, p1: 24, p2: 7, p3: 24, p4: 0, p5: 0, p6: 7, p7: 24, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['osc', 'macro', { model: 13, harm: 0.45, timbre: 0.35, morph: 0.35 }], OUT, SCOPE],
      `seq.voct>osc.model seq.gate>osc.trig osc.out>out.l osc.out>scope.ch1 seq.gate>scope.ch2`),
  },
  {
    name: 'Three-row bassline', category: 'Bass',
    desc: 'SEQ-3x8 plays a bass line: CV 1 is the pitch, CV 2 opens the filter step by step and CV 3 adds resonance accents. Clk thru turns Trig into gates for the ADSR. Press Run, then turn the knobs of each row.',
    patch: build(
      [['seq', 'seq3', { bpm: 118, thru: 1, a0: 0.0, a1: 0.0, a2: 0.5, a3: 0.0, a4: 0.125, a5: 0.0, a6: 0.625, a7: 0.4167, b0: 0.9, b1: 0.3, b2: 0.6, b3: 0.2, b4: 0.8, b5: 0.3, b6: 1, b7: 0.5, c0: 1, c1: 0, c2: 0, c3: 0.5, c4: 1, c5: 0, c6: 0.5, c7: 0, t0: 1, t1: 1, t2: 1, t3: 0, t4: 1, t5: 1, t6: 1, t7: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 200, res: 0.3, cv: 0.35, drive: 0.3, rescv: 0.5 }],
        ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.3, r: 0.08 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.38, fb: 0.25, mix: 0.18 }], OUT, SCOPE],
      `seq.cv1>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l seq.trig>env.gate env.env>vca.cv
       env.env>vcf.cutoff seq.cv2>vcf.cutoff seq.cv3>vcf.res vca.out>scope.ch1 seq.cv2>scope.ch2`),
  },
  {
    name: 'Step drum machine', category: 'Drums & percussion',
    desc: 'SEQ-3x8 as a drum machine: step gates 1 and 5 trigger KICK, steps 3 and 7 SNARE, and Trig plays HAT on every step whose trigger button is on. Press Run and switch the trigger buttons to change the hats.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, t0: 0, t1: 1, t2: 0, t3: 1, t4: 0, t5: 1, t6: 1, t7: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.7, l3: 0.45 }], OUT, SCOPE],
      `seq.s0>kick.trig seq.s4>kick.trig seq.s2>snare.trig seq.s6>snare.trig seq.trig>hat.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1 seq.trig>scope.ch2`),
  },
  {
    name: 'Seven-step arp', category: 'Sequences & arpeggios',
    desc: 'A seven-step pattern drifting against the beat: SEQ-3x8 sends pitch to MACRO\'s Wavetable model, CV 2 to its Timbre and CV 3 to its Morph, and Trig pings its low-pass gate. The PLATE reverb adds space. Press Run.',
    patch: build(
      [['seq', 'seq3', { bpm: 104, steps: 7, thru: 1, a0: 0.0, a1: 0.2917, a2: 0.5, a3: 0.625, a4: 0.7917, a5: 0.5833, a6: 0.4167, a7: 0.0, b0: 0.2, b1: 0.5, b2: 0.8, b3: 0.4, b4: 1, b5: 0.6, b6: 0.3, b7: 0, c0: 0.1, c1: 0.3, c2: 0.5, c3: 0.7, c4: 0.9, c5: 0.6, c6: 0.4, c7: 0 }],
        ['osc', 'macro', { model: 5, harm: 0.5, timbre: 0.1, morph: 0, tcv: 1, mcv: 1, decay: 0.45, color: 0.6 }],
        ['plate', 'plate', { dry: 0.55, wet: 0.4, size: 0.6, decay: 0.6, predelay: 0.02 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig osc.out>plate.l plate.l>out.l plate.r>out.r
       osc.out>scope.ch1 seq.cv2>scope.ch2`),
  },
  {
    name: 'Quantized LFO melody', category: 'Leads',
    desc: 'Two slow LFOs at different rates are mixed into QUANT, set to C minor pentatonic, so their wandering voltage becomes a melody that always stays in key and takes a long time to repeat. A fast LFO square gates the ADSR. Change the scale on QUANT, or turn its Offset.',
    patch: build(
      [['lfo1', 'lfo', { rate: 0.13, amp: 0.3 }], ['lfo2', 'lfo', { rate: 0.31, amp: 0.15 }], ['clock', 'lfo', { rate: 5, amp: 1 }],
        ['mix', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.25, cv: 0.3 }], ['env', 'adsr', { a: 0.003, d: 0.16, s: 0.2, r: 0.15 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.6, wet: 0.4, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `lfo1.tri>mix.i1 lfo2.sin>mix.i2 mix.out>quant.in quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>plate.l
       plate.l>out.l plate.r>out.r clock.sqr>env.gate env.env>vca.cv env.env>vcf.cutoff mix.out>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Mirrored filters', category: 'Pads & strings',
    desc: 'One LFO is split by ATTEN into two opposite copies: channel 1 sweeps the left filter up while channel 2, inverted, sweeps the right one down, so the sound swirls between the speakers. Turn the Offsets to move both sweeps, or the Attens to change their depth.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6 }],
        ['lfo', 'lfo', { rate: 0.35, amp: 1 }], ['atten', 'atten', { att1: 0.6, off1: 0.5, att2: -0.6, off2: 0.5 }],
        ['vcfl', 'vcf', { cutoff: 500, res: 0.45, cv: 0.5 }], ['vcfr', 'vcf', { cutoff: 500, res: 0.45, cv: 0.5 }],
        ['env', 'adsr', { a: 0.08, d: 0.5, s: 0.8, r: 0.8 }], ['vcal', 'vca'], ['vcar', 'vca'], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcfl.in mix.out>vcfr.in
       lfo.tri>atten.in1 atten.out1>vcfl.cutoff atten.out2>vcfr.cutoff vcfl.lpf>vcal.in vcfr.lpf>vcar.in
       keys.gate>env.gate env.env>vcal.cv env.env>vcar.cv vcal.out>out.l vcar.out>out.r atten.out1>scope.ch1 atten.out2>scope.ch2`),
  },
  {
    name: 'Coin-toss drums', category: 'Drums & percussion',
    desc: 'An LFO clock goes into COIN, which tosses two coins on every beat. Channel 1 sends most beats to a closed hi-hat and some to a snare; channel 2 (fed by the same clock) fires the kick on about a third of the beats. The groove never quite repeats. Turn the Prob knobs to make it busier or sparser.',
    patch: build(
      [['clock', 'lfo', { rate: 6, amp: 1 }], ['coin', 'coin', { prob1: 0.22, prob2: 0.65 }],
        ['hat', 'hat', { decay: 0.05 }], ['snare', 'snare'],
        ['kick', 'kick'], ['mix', 'mix', { ...MIX0, l1: 0.45, l2: 0.7, l3: 0.9 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.2, size: 0.3, decay: 0.35 }], OUT, SCOPE],
      `clock.sqr>coin.in1 coin.a1>hat.trig coin.b1>snare.trig coin.a2>kick.trig hat.out>mix.i1 snare.out>mix.i2 kick.out>mix.i3
       mix.out>plate.l plate.l>out.l plate.r>out.r coin.a2>scope.ch1 coin.b1>scope.ch2`),
  },
  {
    name: 'Mixed band', category: 'Bands & grooves',
    desc: 'A small band on MIX-8: SEQ-3x8 plays KICK, SNARE and HAT and a bass line, each on its own channel, panned apart. Send A feeds a DELAY and send B a PLATE reverb, shared by the channels through their Aux knobs. Press Run on SEQ-3x8, then try Mute, Solo and the Aux knobs.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, a0: 0.0, a1: 0.0, a2: 0.5, a3: 0.0, a4: 0.0, a5: 0.4167, a6: 0.5, a7: 0.2917, b0: 0.9, b1: 0.3, b2: 0.6, b3: 0.3, b4: 0.8, b5: 0.3, b6: 0.7, b7: 0.4, t0: 1, t1: 1, t2: 1, t3: 1, t4: 1, t5: 1, t6: 1, t7: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 180, res: 0.4, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.14, s: 0.2, r: 0.06 }], ['vca', 'vca'],
        ['mixer', 'mix8', { lvl1: 0.9, lvl2: 0.7, pan2: 0.15, b2: 0.35, lvl3: 0.45, pan3: 0.45, a3: 0.3, lvl4: 0.8, pan4: -0.1, a4: 0.2, b4: 0.15, master: 0.45 }],
        ['dly', 'delay', { time: 0.4, fb: 0.4, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.5, decay: 0.55 }], OUT, SCOPE],
      `seq.s0>kick.trig seq.s4>kick.trig seq.s2>snare.trig seq.s6>snare.trig seq.trig>hat.trig
       seq.cv1>vco.voct seq.cv2>vcf.cutoff seq.clk>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       kick.out>mixer.l1 snare.out>mixer.l2 hat.out>mixer.l3 vca.out>mixer.l4
       mixer.sal>dly.in dly.out>mixer.ral mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Auto-pan pad', category: 'Pads & strings',
    desc: 'Three oscillators on three MIX-8 channels, each opened by one ADSR through the channels\' Lvl CV inputs, so the mixer is also the VCA. Channel 1 sits left, channel 2 right, and an LFO on channel 3\'s Pan input sweeps the upper octave from side to side. Send B adds a PLATE reverb.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.1 }], ['vco3', 'vco', { freq: 12, fine: -0.05 }],
        ['vcf', 'vcf', { cutoff: 1200, res: 0.2 }], ['lfo', 'lfo', { rate: 0.25, amp: 1 }], ['env', 'adsr', { a: 0.4, d: 0.6, s: 0.8, r: 1.2 }],
        ['mixer', 'mix8', { lvl1: 0.7, pan1: -0.7, b1: 0.3, lvl2: 0.7, pan2: 0.7, b2: 0.3, lvl3: 0.55, b3: 0.35, retb: 0.5, master: 0.6 }],
        ['plate', 'plate', { dry: 0, wet: 1, size: 0.7, decay: 0.55 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.voct>vco3.voct keys.gate>env.gate
       vco1.saw>vcf.in vcf.lpf>mixer.l1 vco2.tri>mixer.l2 vco3.sin>mixer.l3 lfo.sin>mixer.pc3
       env.env>mixer.lc1 env.env>mixer.lc2 env.env>mixer.lc3
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Synced ping-pong', category: 'Sequences & arpeggios',
    desc: 'SEQ-3x8 plays a wavetable arpeggio on MACRO, and its clock drives DDL-2\'s Sync input, so the Ping-pong echoes land on a dotted eighth (÷3, three steps) and bounce between left and right. Press Run, then try the other ratios with the Time knob.',
    patch: build(
      [['seq', 'seq3', { bpm: 100, a0: 0.0, a1: 0.2917, a2: 0.5, a3: 0.625, a4: 0.7917, a5: 0.5833, a6: 0.4167, a7: 0.2083, b0: 0.2, b1: 0.5, b2: 0.8, b3: 0.4, b4: 1, b5: 0.6, b6: 0.3, b7: 0.1, c0: 0.1, c1: 0.3, c2: 0.5, c3: 0.7, c4: 0.9, c5: 0.6, c6: 0.4, c7: 0.2 }],
        ['osc', 'macro', { model: 5, harm: 0.5, timbre: 0.1, morph: 0, tcv: 1, mcv: 1, decay: 0.35, color: 0.6 }],
        ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.55, mix: 0.4 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig seq.clk>echo.sync
       osc.out>echo.inl echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.outr>scope.ch2`),
  },
  {
    name: 'Dub filter echo', category: 'Effects & textures',
    desc: 'Short synth stabs from the keyboard go into DDL-2 in Single mode with high feedback. Its Send goes through a second VCF, swept slowly by an LFO, and back into Return, so each repeat is filtered again and the echoes darken and swirl like a dub delay. Play short notes on the keys.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.18, s: 0, r: 0.1 }], ['vca', 'vca'],
        ['echo', 'ddl', { mode: 2, time: 0.6435, fb: 0.7, mix: 0.45 }],
        ['loopf', 'vcf', { cutoff: 1400, res: 0.3, cv: 0.35 }], ['lfo', 'lfo', { rate: 0.12, amp: 0.8 }], OUT, SCOPE],
      `keys.voct>vco.voct keys.gate>env.gate vco.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
       vca.out>echo.inl echo.send>loopf.in loopf.lpf>echo.ret lfo.sin>loopf.cutoff
       echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.send>scope.ch2`),
  },
  {
    name: 'Tape chorus', category: 'Pads & strings',
    desc: 'A keyboard pad through DDL-2 in Dual mode with short times in Tape mode. A slow LFO moves both delay times in opposite directions (Time CV R follows Time CV L, with its knob reversed), bending the pitch of the two sides apart for a wide, warbling stereo chorus. Press Loop to freeze a chord.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: -12, fine: 0.06 }], ['vcf', 'vcf', { cutoff: 1600, res: 0.15 }],
        ['env', 'adsr', { a: 0.25, d: 0.5, s: 0.8, r: 0.9 }], ['vca', 'vca'], ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.6, master: 1 }],
        ['lfo', 'lfo', { rate: 0.7, amp: 1 }],
        ['echo', 'ddl', { mode: 0, time: 0.3356, tl: 0.07, tr: -0.07, fb: 0.15, mix: 0.5 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.gate>env.gate vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in
       vcf.lpf>vca.in env.env>vca.cv vca.out>echo.inl lfo.sin>echo.tl
       echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.outr>scope.ch2`),
  },
  {
    name: 'Clocked band', category: 'Bands & grooves',
    desc: 'One CLOCK drives everything in step: ×4 clocks a SEQ-3x8 bass line, ×2 clocks a second SEQ-3x8 that plays a lead at half the speed, ×1 strikes the kick and syncs the DDL-2 echo, and the bass sequencer\'s step 5 plays the snare. CLOCK\'s Reset and Run outputs start both sequencers on step 1 with it. Press Run on CLOCK only, then turn its Tempo.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }],
        ['bassseq', 'seq3', { thru: 1, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.25, a5: 0, a6: 0.4167, a7: 0.2917 }],
        ['leadseq', 'seq3', { a0: 0.5, a1: 0.625, a2: 0.7917, a3: 0.625, a4: 0.875, a5: 0.7917, a6: 0.625, a7: 0.5833, t3: 0, t7: 0 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['bass', 'vco', { freq: -24 }], ['bassf', 'vcf', { cutoff: 220, res: 0.4, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.15, s: 0.3, r: 0.06 }], ['vca', 'vca'],
        ['lead', 'macro', { model: 0, freq: -12, harm: 0.25, timbre: 0.4, morph: 0.6, decay: 0.45, color: 0.6 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.6, l3: 0.7, l4: 0.45, master: 0.65 }],
        ['echo', 'ddl', { mode: 0, time: 0.6667, tr: -0.05, fb: 0.35, mix: 0.3 }], OUT, SCOPE],
      `clock.x4>bassseq.clk clock.x2>leadseq.clk clock.reset>bassseq.reset clock.reset>leadseq.reset
       clock.run>bassseq.run clock.run>leadseq.run clock.x1>kick.trig bassseq.s4>snare.trig
       bassseq.cv1>bass.voct bass.saw>bassf.in bassf.lpf>vca.in bassseq.trig>env.gate env.env>vca.cv env.env>bassf.cutoff
       leadseq.cv1>lead.voct leadseq.trig>lead.trig
       kick.out>mix.i1 snare.out>mix.i2 vca.out>mix.i3 lead.out>mix.i4 mix.out>echo.inl clock.x1>echo.sync
       echo.outl>out.l echo.outr>out.r clock.x4>scope.ch1 clock.x1>scope.ch2`),
  },
  {
    name: 'Polyrhythm 4:3', category: 'Drums & percussion',
    desc: 'Four against three from one CLOCK: ×4 plays a hi-hat in sixteenths while ×3 rings a MACRO Modal bell in triplets over KICK on every beat (×1). The patterns line up again on every beat. Press Run on CLOCK, and look at ×4 and ×3 on SCOPE.',
    patch: build(
      [['clock', 'clock', { bpm: 96 }],
        ['hat', 'hat', { decay: 0.05 }],
        ['bell', 'macro', { model: 12, freq: 7, harm: 0.35, timbre: 0.6, morph: 0.4 }],
        ['kick', 'kick'],
        ['mix', 'mix', { l1: 0.4, l2: 0.6, l3: 0.9, l4: 0, master: 0.8 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.3, size: 0.45, decay: 0.5 }], OUT, SCOPE],
      `clock.x4>hat.trig clock.x3>bell.trig clock.x1>kick.trig hat.out>mix.i1 bell.out>mix.i2 kick.out>mix.i3
       mix.out>plate.l plate.l>out.l plate.r>out.r clock.x4>scope.ch1 clock.x3>scope.ch2`),
  },
  {
    name: 'Changes every bar', category: 'Generative',
    desc: 'A slower division of the clock changes the music once a bar: CLOCK ×4 steps a SEQ-3x8 bass riff, while ÷4 (once every four beats) makes S&H pick a new random voltage. ATTEN shrinks it, a MIX adds it to the riff, and QUANT keeps the result in C minor, so the riff moves to a new place in the scale every bar. Press Run on CLOCK.',
    patch: build(
      [['clock', 'clock', { bpm: 118 }],
        ['seq', 'seq3', { thru: 1, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.125, a5: 0, a6: 0.2917, a7: 0.4167 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.07 }], ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { n1: 0, n4: 0, n6: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.45, cv: 0.4, drive: 0.2 }], ['env', 'adsr', { a: 0.002, d: 0.16, s: 0.3, r: 0.06 }], ['vca', 'vca', { level: 0.55 }],
        ['dly', 'delay', { time: 0.38, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d4>sh.trig1 sh.out1>atten.in1
       seq.cv1>add.i1 atten.out1>add.i2 add.out>quant.in quant.out>vco.voct
       vco.saw>vcf.in vcf.lpf>vca.in seq.trig>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>dly.in dly.out>out.l
       atten.out1>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Random melody', category: 'Generative',
    desc: 'The classic generative patch. On every beat of an LFO clock, S&H samples its built-in noise. ATTEN narrows that random voltage to about two octaves, and QUANT snaps it to C minor pentatonic, so every note is new but always in key. The same clock gates the envelope. Turn Atten 1 for a wider or narrower range, or change the scale on QUANT.',
    patch: build(
      [['clock', 'lfo', { rate: 4, amp: 1 }], ['sh', 'sh'], ['atten', 'atten', { att1: 0.22 }],
        ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1200, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.45, r: 0.12 }], ['vca', 'vca'],
        ['dly', 'delay', { time: 0.375, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `clock.sqr>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct
       vco.saw>vcf.in vcf.lpf>vca.in clock.sqr>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>dly.in dly.out>out.l
       sh.out1>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Random filter steps', category: 'Effects & textures',
    desc: 'The sound of old science-fiction computers: S&H samples noise eight times a second and sends each random voltage to the cutoff of a resonant VCF, so the filter jumps to a new place on every step. Hold a key to hear it, and turn the LFO Rate to change the speed.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: -12 }], ['clock', 'lfo', { rate: 8, amp: 1 }], ['sh', 'sh'],
        ['vcf', 'vcf', { cutoff: 700, res: 0.75, cv: 0.45 }], ['env', 'adsr', { a: 0.01, d: 0.3, s: 0.85, r: 0.4 }], ['vca', 'vca', { level: 0.6 }],
        ['dly', 'delay', { time: 0.25, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>vcf.in clock.sqr>sh.trig1 sh.out1>vcf.cutoff vcf.lpf>vca.in
       keys.gate>env.gate env.env>vca.cv vca.out>dly.in dly.out>out.l sh.out1>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'Staircase arpeggio', category: 'Sequences & arpeggios',
    desc: 'S&H samples a slow LFO triangle instead of noise: a fast clock takes snapshots of the smooth sweep, turning it into a staircase that QUANT plays as rising and falling arpeggios in C major. A MACRO wavetable voice is struck on every step. SCOPE shows the smooth wave and its steps. Turn the slow LFO\'s Rate and Amount to reshape the arpeggio.',
    patch: build(
      [['sweep', 'lfo', { rate: 0.18, amp: 0.4 }], ['clock', 'lfo', { rate: 7, amp: 1 }], ['sh', 'sh'],
        ['quant', 'quant', { n1: 0, n3: 0, n6: 0, n8: 0, n10: 0 }],
        ['osc', 'macro', { model: 5, harm: 0.45, timbre: 0.35, morph: 0.3, decay: 0.35, color: 0.6 }],
        ['plate', 'plate', { dry: 0.5, wet: 0.3, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `sweep.tri>sh.in1 clock.sqr>sh.trig1 sh.out1>quant.in quant.out>osc.voct clock.sqr>osc.trig
       osc.out>plate.l plate.l>out.l plate.r>out.r sweep.tri>scope.ch1 sh.out1>scope.ch2`),
  },
  {
    name: 'Gliding bassline', category: 'Bass',
    desc: 'An acid bass line whose notes slide into each other: SLEW sits between SEQ-3x8\'s CV 1 and the VCO, so every jump in pitch becomes a short exponential glide, the portamento of a classic bass synth. Press Run, then turn Rise 1 and Fall 1 for slower or faster slides, or set Rise short and Fall long to glide only downwards.',
    patch: build(
      [['seq', 'seq3', { bpm: 124, thru: 1, a0: 0, a1: 0.5, a2: 0, a3: 0.25, a4: 0.5417, a5: 0.125, a6: 0.5, a7: 0.2917, t3: 0 }],
        ['slew', 'slew', { rise1: 0.07, fall1: 0.07, shape1: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 240, res: 0.72, cv: 0.5, drive: 0.4 }],
        ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.25, r: 0.08 }], ['vca', 'vca', { level: 0.55 }], ['dly', 'delay', { time: 0.36, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `seq.cv1>slew.in1 slew.out1>vco.voct vco.saw>vcf.in vcf.lpf>vca.in seq.trig>env.gate env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>out.l seq.cv1>scope.ch1 slew.out1>scope.ch2`),
  },
  {
    name: 'Lag envelope swell', category: 'Pads & strings',
    desc: 'SLEW as an envelope: the KEYS gate goes into In 1, so Out 1 rises slowly while a key is held and falls slowly when it is let go. That opens the VCA in place of an ADSR, with Rise as the attack and Fall as the release. Channel 2, fed the same gate through the normalled In 2, has exponential shape and different times and sweeps the filter. Play slow chords.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12, fine: 0.1 }], ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.4 }],
        ['slew', 'slew', { rise1: 1.2, fall1: 2.5, rise2: 2.5, fall2: 1.5, shape2: 1 }],
        ['vcf', 'vcf', { cutoff: 300, res: 0.25, cv: 0.4 }], ['vca', 'vca', { level: 0.7 }],
        ['plate', 'plate', { dry: 0.7, wet: 0.45, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.tri>mix.i2 mix.out>vcf.in vcf.lpf>vca.in
       keys.gate>slew.in1 slew.out1>vca.cv slew.out2>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r
       slew.out1>scope.ch1 slew.out2>scope.ch2`),
  },
  {
    name: 'Smooth random', category: 'Effects & textures',
    desc: 'S&H makes a new random voltage every two-thirds of a second, and SLEW turns its jumps into slow curves, so the filter wanders smoothly instead of stepping. SCOPE shows the steps (channel 1) and the smoothed result (channel 2). Hold a note, and turn Rise 1 and Fall 1 to make the movement lazier or more nervous.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -12 }], ['vco2', 'vco', { freq: -12, fine: 0.12 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6 }],
        ['clock', 'lfo', { rate: 1.5, amp: 1 }], ['sh', 'sh'], ['slew', 'slew', { rise1: 0.5, fall1: 0.5, shape1: 1 }],
        ['vcf', 'vcf', { cutoff: 650, res: 0.5, cv: 0.45 }], ['env', 'adsr', { a: 0.2, d: 0.5, s: 0.9, r: 1 }], ['vca', 'vca', { level: 0.65 }],
        ['plate', 'plate', { dry: 0.75, wet: 0.35, size: 0.6, decay: 0.55 }], OUT, ['scope', 'scope', { time: 1000 }]],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in vcf.lpf>vca.in
       clock.sqr>sh.trig1 sh.out1>slew.in1 slew.out1>vcf.cutoff keys.gate>env.gate env.env>vca.cv
       vca.out>plate.l plate.l>out.l plate.r>out.r sh.out1>scope.ch1 slew.out1>scope.ch2`),
  },
  {
    name: 'Filter ping melody', category: 'Sequences & arpeggios',
    desc: 'No oscillator at all: SVF\'s Res is set so high that each short trigger from SEQ-3x8 makes the filter ring like a struck marimba bar, and CV 1 into V/Oct sets the pitch of each ring. ATTEN sets how hard the triggers strike. Press Run, then turn Res for longer or shorter rings and Cutoff to transpose.',
    patch: build(
      [['seq', 'seq3', { bpm: 108, a0: 0, a1: 0.2917, a2: 0.5, a3: 0.1667, a4: 0.375, a5: 0.6667, a6: 0.5, a7: 0.2917 }],
        ['atten', 'atten', { att1: 0.25 }], ['svf', 'svf', { cutoff: 261.6, res: 0.955 }],
        ['plate', 'plate', { dry: 0.75, wet: 0.4, size: 0.5, decay: 0.55 }], OUT, SCOPE],
      `seq.trig>atten.in1 atten.out1>svf.in seq.cv1>svf.voct svf.bp>plate.l plate.l>out.l plate.r>out.r
       svf.bp>scope.ch1 seq.trig>scope.ch2`),
  },
  {
    name: 'Split-band stereo', category: 'Effects & textures',
    desc: 'One filter, two outputs at once: SVF\'s low-pass goes to the left speaker and its high-pass to the right. A slow LFO sweeps the cutoff, so the sound moves across the stereo field as the split point rises and falls. Play and hold chords.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6 }],
        ['env', 'adsr', { a: 0.05, d: 0.5, s: 0.85, r: 0.8 }], ['vca', 'vca'],
        ['lfo', 'lfo', { rate: 0.2, amp: 1 }], ['svf', 'svf', { cutoff: 2000, res: 0.35, cv: 0.5 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vca.in keys.gate>env.gate env.env>vca.cv
       vca.out>svf.in lfo.tri>svf.cut svf.lp>out.l svf.hp>out.r svf.lp>scope.ch1 svf.hp>scope.ch2`),
  },
  {
    name: 'Notch phaser pad', category: 'Pads & strings',
    desc: 'SVF\'s Notch output removes a band of frequencies, and an LFO slowly sweeps that band up and down. The moving gap in the spectrum gives a swirling, phaser-like pad. Turn Res for a narrower notch, or try the BP output for a vocal sweep instead.',
    patch: build(
      [KEYS, ['vco1', 'vco', { fine: -0.1 }], ['vco2', 'vco', { fine: 0.1 }], ['noise', 'noise', { level: 0.3 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6, l3: 0.15 }],
        ['env', 'adsr', { a: 0.4, d: 0.6, s: 0.85, r: 1.2 }], ['vca', 'vca'],
        ['lfo', 'lfo', { rate: 0.15, amp: 1 }], ['svf', 'svf', { cutoff: 800, res: 0.45, cv: 0.55 }],
        ['plate', 'plate', { dry: 0.7, wet: 0.4, size: 0.65, decay: 0.6 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 noise.pink>mix.i3 mix.out>vca.in
       keys.gate>env.gate env.env>vca.cv vca.out>svf.in lfo.tri>svf.cut svf.notch>plate.l plate.l>out.l plate.r>out.r
       svf.notch>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Ring bell', category: 'Keys & plucks',
    desc: 'Two sine waves multiplied: RING outputs only their sum and difference frequencies, which do not fit the harmonic series, so a plain pair of sines becomes a clangorous bell. Both oscillators follow the keyboard; an ADSR with a long decay strikes it. Turn VCO 2 Freq for other metals.',
    patch: build(
      [KEYS, ['car', 'vco'], ['mod', 'vco', { freq: 7.37 }], ['ring', 'ring'],
        ['env', 'adsr', { a: 0.002, d: 1.8, s: 0, r: 1.5 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.75, wet: 0.4, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `keys.voct>car.voct keys.voct>mod.voct car.sin>ring.a mod.sin>ring.b ring.out>vca.in keys.gate>env.gate env.env>vca.cv
       vca.out>plate.l plate.l>out.l plate.r>out.r ring.out>scope.ch1 mod.sin>scope.ch2`),
  },
  {
    name: 'Tremolo keys', category: 'Keys & plucks',
    desc: 'RING as a VCA for a slow wave: an LFO at B with Mix at 50% makes the volume of an electric-piano-like voice pulse up and down, a classic tremolo. Turn Mix for a deeper effect and the LFO Rate for its speed.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.25 }],
        ['vcf', 'vcf', { cutoff: 1500, res: 0.1, cv: 0.3 }], ['env', 'adsr', { a: 0.003, d: 1.2, s: 0.4, r: 0.5 }], ['vca', 'vca'],
        ['lfo', 'lfo', { rate: 5, amp: 1 }], ['ring', 'ring', { mix: 0.5 }], ['dly', 'delay', { time: 0.3, fb: 0.2, mix: 0.15 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.tri>mix.i1 vco2.sin>mix.i2 mix.out>vcf.in vcf.lpf>vca.in keys.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>ring.a lfo.sin>ring.b ring.out>dly.in dly.out>out.l ring.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Robot voice', category: 'Effects & textures',
    desc: 'The choir sample from SAMPLER multiplied by a low, steady VCO sine at about 100 Hz: the voice keeps its vowels but loses its pitch, like a classic science-fiction robot. Play keys, and turn the VCO Freq for a higher or lower robot.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.2, level: 0.9 }, 'builtin:vox'], ['robot', 'vco', { freq: -16 }], ['ring', 'ring'],
        ['dly', 'delay', { time: 0.18, fb: 0.25, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>smp.voct keys.gate>smp.gate smp.out>ring.a robot.sin>ring.b ring.out>dly.in dly.out>out.l
       ring.out>scope.ch1 smp.out>scope.ch2`),
  },
  {
    name: 'Sampled piano', category: 'Keys & plucks',
    desc: 'The built-in piano sample played across the keyboard by V/Oct, with a gentle release and a little room echo.',
    patch: build(
      [KEYS, ['smp', 'sampler', { rel: 0.35, level: 0.85 }, 'builtin:piano'], ['dly', 'delay', { time: 0.22, fb: 0.2, mix: 0.14 }], OUT, SCOPE],
      `keys.voct>smp.voct keys.gate>smp.gate smp.out>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Choir pad', category: 'Pads & strings',
    desc: 'A looping “aah” choir sample, faded in and out by an ADSR through the VCA and softened by the filter, with a long echo.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 1.4, level: 0.9 }, 'builtin:vox'], ['vcf', 'vcf', { cutoff: 2400, res: 0.1 }],
        ['env', 'adsr', { a: 0.45, d: 0.8, s: 0.85, r: 1.3 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.38, fb: 0.45, mix: 0.3 }], OUT, SCOPE],
      `keys.voct>smp.voct keys.gate>smp.gate keys.gate>env.gate smp.out>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l
       vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Drum loop', category: 'Drums & percussion',
    desc: 'A one-bar beat that loops while you hold any key. Turn Pitch to change its speed, Start and End to loop part of it, and the VCF to filter it.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['vcf', 'vcf', { cutoff: 18000, res: 0.15 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>vcf.in vcf.lpf>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Kalimba sequence', category: 'Sequences & arpeggios',
    desc: 'SEQ-8 plays the kalimba sample as a melody, in one-shot mode so every note rings out, with a slow LFO filter sweep and echoes. Press Run.',
    patch: build(
      [['seq', 'seq', { bpm: 96, len: 0.3, p0: 0, p1: 7, p2: 12, p3: 7, p4: 3, p5: 10, p6: 15, p7: 10, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['smp', 'sampler', { mode: 0, level: 0.9 }, 'builtin:kalimba'], ['lfo', 'lfo', { rate: 0.15, amp: 0.6 }],
        ['vcf', 'vcf', { cutoff: 1500, res: 0.25, cv: 0.35 }], ['dly', 'delay', { time: 0.47, fb: 0.5, mix: 0.35 }], OUT, SCOPE],
      `seq.voct>smp.voct seq.gate>smp.gate smp.out>vcf.in lfo.tri>vcf.cutoff vcf.lpf>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Reverse swell', category: 'Effects & textures',
    desc: 'The piano sample played backwards, so each note swells up and stops, with a deep echo. Try the kalimba sample too.',
    patch: build(
      [KEYS, ['smp', 'sampler', { rev: 1, start: 0.35, rel: 0.25, level: 0.9 }, 'builtin:piano'], ['dly', 'delay', { time: 0.5, fb: 0.55, mix: 0.4 }], OUT, SCOPE],
      `keys.voct>smp.voct keys.gate>smp.gate smp.out>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Kick drum', category: 'Drums & percussion',
    desc: 'KICK on its own: press any key to hit it. KEYS V/Oct also goes to Tune, so higher keys play higher drums, from a deep kick on the low keys to toms further up. Turn Decay for a short or booming kick, and Snap for a soft or punchy attack.',
    patch: build(
      [KEYS, ['kick', 'kick'], OUT, SCOPE],
      `keys.gate>kick.trig keys.voct>kick.tune kick.out>out.l kick.out>scope.ch1 keys.gate>scope.ch2`),
  },
  {
    name: 'Snare drum', category: 'Drums & percussion',
    desc: 'SNARE on its own: press any key to hit it, and higher keys tune it up. Snap sets how much of the rattling snare wires you hear: turn it down for a tom-like knock, up for a bright crack or a clap. Decay sets how long the wires ring.',
    patch: build(
      [KEYS, ['snare', 'snare'], ['plate', 'plate', { dry: 0.9, wet: 0.25, size: 0.4, decay: 0.4 }], OUT, SCOPE],
      `keys.gate>snare.trig keys.voct>snare.tune snare.out>plate.l plate.l>out.l plate.r>out.r snare.out>scope.ch1 keys.gate>scope.ch2`),
  },
  {
    name: 'Hi-hat', category: 'Drums & percussion',
    desc: 'Closed and open hi-hats: EUCLID plays a closed HAT on 12 of 16 sixteenths and an open HAT on the four off-beats. Press Run on EUCLID. Turn Decay to open or close each hat, Snap from noise to metallic ring, and EUCLID\'s Hits knobs for new patterns.',
    patch: build(
      [['euclid', 'euclid', { bpm: 110, len1: 16, hits1: 12, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['hat1', 'hat', { decay: 0.045, snap: 0.45 }], ['hat2', 'hat', { decay: 0.35, snap: 0.6 }],
        ['mix', 'mix', { ...MIX0, l1: 0.5, l2: 0.6, master: 0.8 }], OUT, SCOPE],
      `euclid.out1>hat1.trig euclid.out3>hat2.trig hat1.out>mix.i1 hat2.out>mix.i2 mix.out>out.l mix.out>scope.ch1 hat2.out>scope.ch2`),
  },
  {
    name: 'Rise-fall pluck', category: 'Keys & plucks',
    desc: 'FUNC as an envelope. Each key triggers channel 1, which rises in 2 ms and falls in 0.6 s on an exponential curve. That one shape opens both the VCA and the filter. Try Rise for a softer attack, Fall for the length of the note, and Curve from Log to Exp to hear the shape change.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 200, res: 0.35, cv: 0.6 }], ['func', 'func', { rise1: 0.002, fall1: 0.6, curve1: 0.7 }],
        ['vca', 'vca', { level: 0.8 }], ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>func.trig1
       func.out1>vca.cv func.out1>vcf.cutoff vca.out>scope.ch1 func.out1>scope.ch2`),
  },
  {
    name: 'Self-cycling bounce', category: 'Generative',
    desc: 'FUNC channel 1 cycles on its own as a clock, its speed drifting with a slow LFO on Time 1. At the end of each cycle, EOC 1 triggers channel 2, a short envelope, and S&H picks a new random note from a minor pentatonic scale. Turn Rise 1 and Fall 1 to change the speed and swing.',
    patch: build(
      [['func', 'func', { rise1: 0.04, fall1: 0.22, curve1: -0.5, cycle1: 1, rise2: 0.003, fall2: 0.5, curve2: 0.3 }], ['lfo', 'lfo', { rate: 0.08, amp: 0.15 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.25 }], ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { freq: 12 }], ['vca', 'vca', { level: 0.6 }], ['plate', 'plate', { dry: 0.9, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `lfo.sin>func.time1 func.eoc1>func.trig2 func.eoc1>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct
       vco.saw>vca.in func.out2>vca.cv vca.out>plate.l plate.l>out.l plate.r>out.r func.out1>scope.ch1 func.out2>scope.ch2`),
  },
  {
    name: 'Ducking pad', category: 'Bands & grooves',
    desc: 'FOLLOW listens to the kick drum, and its Inv output, which drops when the kick is loud, drives the pad\'s VCA, so the pad ducks on every beat and swells back. EUCLID plays the kick (4 hits in 16) and an off-beat hi-hat. Press Run on EUCLID and hold a key for the pad. Release on FOLLOW sets how fast the pad comes back.',
    patch: build(
      [KEYS, ['euclid', 'euclid', { bpm: 118, len1: 16, hits1: 4, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['kick', 'kick'], ['hat', 'hat', { decay: 0.25 }],
        ['vco1', 'vco', { freq: -12 }], ['vco2', 'vco', { freq: -12, fine: 0.12 }], ['pmix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6 }],
        ['vcf', 'vcf', { cutoff: 900, res: 0.2 }], ['vca', 'vca'], ['follow', 'follow', { gain: 0.8, att: 0.002, rel: 0.12 }],
        ['mix', 'mix', { ...MIX0, l1: 0.85, l2: 0.35, l3: 0.7, master: 0.7 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out3>hat.trig kick.out>follow.in follow.inv>vca.cv
       keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>pmix.i1 vco2.saw>pmix.i2 pmix.out>vcf.in vcf.lpf>vca.in
       kick.out>mix.i1 hat.out>mix.i2 vca.out>mix.i3 mix.out>out.l mix.out>scope.ch1 follow.env>scope.ch2`),
  },
  {
    name: 'Drum loop auto-wah', category: 'Effects & textures',
    desc: 'FOLLOW turns the loudness of the drum loop into a voltage that opens a resonant SVF band-pass filter, so every hit makes a "wah". Hold any key to play the loop. Turn FOLLOW Gain for a stronger sweep and Release for a slower one.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['follow', 'follow', { gain: 2, att: 0.003, rel: 0.12 }],
        ['svf', 'svf', { cutoff: 300, res: 0.8, cv: 0.6 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 1, master: 1 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>svf.in smp.out>follow.in follow.env>svf.cut smp.out>mix.i1 svf.bp>mix.i2
       mix.out>out.l mix.out>scope.ch1 follow.env>scope.ch2`),
  },
  {
    name: 'Logic rhythms', category: 'Drums & percussion',
    desc: 'Drum patterns made with gate logic from one CLOCK. The kick plays every beat. The clap is ×1 Xor ÷2, which lands on "and-1, 2, and-3, 4". The hi-hats are ×4 And a gate from the comparator, which is high while a slow LFO is above Threshold, so the hats come and go over the bars. Press Run on CLOCK.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }], ['logic1', 'logic'], ['logic2', 'logic', { th: 1.5 }], ['lfo', 'lfo', { rate: 0.11, amp: 1 }],
        ['kick', 'kick'], ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.95 }],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.55, l3: 0.4, master: 0.6 }], OUT, SCOPE],
      `clock.x1>kick.trig clock.x1>logic1.a clock.d2>logic1.b logic1.xor>clap.trig
       clock.x4>logic2.a lfo.sin>logic2.in logic2.gt>logic2.b logic2.and>hat.trig
       kick.out>mix.i1 clap.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Comparator melody', category: 'Generative',
    desc: 'Two LFOs at unrelated speeds are added in a MIX, and LOGIC\'s comparator plays a note whenever their sum rises above Threshold. Each note lasts as long as the sum stays above it, and S&H picks its pitch, so the melody never quite repeats. Raise Threshold for fewer, shorter notes.',
    patch: build(
      [['lfo1', 'lfo', { rate: 1.3, amp: 1 }], ['lfo2', 'lfo', { rate: 0.71, amp: 1 }], ['mix', 'mix', { ...MIX0, l1: 0.5, l2: 0.5, master: 1 }],
        ['logic', 'logic', { th: 1.2 }], ['sh', 'sh'], ['atten', 'atten', { att1: 0.3 }], ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.005, d: 0.3, s: 0.4, r: 0.4 }], ['vca', 'vca', { level: 1 }],
        ['plate', 'plate', { dry: 0.9, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `lfo1.sin>mix.i1 lfo2.tri>mix.i2 mix.out>logic.in logic.gt>env.gate logic.gt>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in
       quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r
       mix.out>scope.ch1 logic.gt>scope.ch2`),
  },
  {
    name: 'Euclidean drums', category: 'Drums & percussion',
    desc: 'A drum machine without step buttons: EUCLID spreads 4 kicks, 2 snares (rotated onto beats 2 and 4) and 11 hi-hats evenly over 16 steps. Press Run, then turn the Hits and Rotate knobs to find new grooves; the rings show each pattern.',
    patch: build(
      [['euclid', 'euclid', { bpm: 116, len1: 16, hits1: 4, rot1: 0, len2: 16, hits2: 2, rot2: 4, len3: 16, hits3: 11, rot3: 0 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.65, l3: 0.35, master: 0.6 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out2>snare.trig euclid.out3>hat.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1`),
  },
  {
    name: 'Euclidean polymeter', category: 'Sequences & arpeggios',
    desc: 'Three plucked MACRO voices on EUCLID channels of different lengths: 5 hits in 16, 4 in 12 and 3 in 7. Because the lengths differ, the parts slide against each other and the combined pattern takes many bars to repeat. Press Run.',
    patch: build(
      [['euclid', 'euclid', { bpm: 100, len1: 16, hits1: 5, rot1: 0, len2: 12, hits2: 4, rot2: 1, len3: 7, hits3: 3, rot3: 0 }],
        ['low', 'macro', { model: 12, freq: -12, harm: 0.3, timbre: 0.4, morph: 0.5 }], ['mid', 'macro', { model: 12, freq: 7, harm: 0.4, timbre: 0.5, morph: 0.4 }],
        ['high', 'macro', { model: 11, freq: 15, harm: 0.5, timbre: 0.6, morph: 0.5 }],
        ['mixer', 'mix8', { lvl1: 0.75, pan1: -0.3, b1: 0.3, lvl2: 0.55, pan2: 0.45, b2: 0.4, lvl3: 0.45, pan3: -0.1, b3: 0.5, master: 0.6 }],
        ['plate', 'plate', { dry: 0, wet: 1, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `euclid.out1>low.trig euclid.out2>mid.trig euclid.out3>high.trig low.out>mixer.l1 mid.out>mixer.l2 high.out>mixer.l3
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1`),
  },
  {
    name: 'West coast pluck', category: 'Keys & plucks',
    desc: 'West-coast style: a plain triangle goes through FOLD, and the envelope drives both the amount of folding and the VCA. Each note starts bright and metallic and softens as it dies away, without any filter. Turn FOLD\'s Fold and CV amount, and try Bias for a reedier tone.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['fold', 'fold', { fold: 0.1, cvamt: 0.6 }], ['env', 'adsr', { a: 0.002, d: 0.6, s: 0.1, r: 0.5 }], ['vca', 'vca', { level: 0.8 }],
        ['dly', 'delay', { time: 0.33, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.tri>fold.in env.env>fold.cv fold.out>vca.in env.env>vca.cv keys.gate>env.gate
       vca.out>dly.in dly.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Fuzz bass', category: 'Bass',
    desc: 'A saw bass driven hard through FOLD\'s Drive for fuzz, then tamed by a low-pass filter that the envelope opens on each note. Turn Drive down for a cleaner growl, or add a little Fold for a buzzier edge.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: -24 }], ['fold', 'fold', { fold: 0.05, drive: 0.7 }], ['vcf', 'vcf', { cutoff: 250, res: 0.3, cv: 0.45 }],
        ['env', 'adsr', { a: 0.003, d: 0.3, s: 0.5, r: 0.15 }], ['vca', 'vca', { level: 0.6 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>fold.in fold.out>vcf.in vcf.lpf>vca.in keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff
       vca.out>out.l vca.out>scope.ch1 fold.out>scope.ch2`),
  },
  {
    name: 'Lo-fi drum loop', category: 'Effects & textures',
    desc: 'The drum loop through FOLD\'s bitcrusher: 6 bits and a 6 kHz sample rate, like an old sampler, with a slow LFO adding a little folding now and then. Hold any key to play the loop. Turn Bits and Rate up to clean it, down to destroy it.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['fold', 'fold', { fold: 0, bits: 6, rate: 6000, cvamt: 0.25 }],
        ['lfo', 'lfo', { rate: 0.2, amp: 1 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>fold.in lfo.tri>fold.cv fold.out>out.l fold.out>scope.ch1`),
  },
  {
    name: 'Chorus strings', category: 'Pads & strings',
    desc: 'Two slightly detuned saws with a slow attack, made wide and lush by CHORUS in stereo and a plate reverb. Hold chords. Switch CHORUS to Flanger or Phaser to compare the three effects on the same sound.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.08 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6 }], ['vcf', 'vcf', { cutoff: 2500, res: 0.1 }],
        ['env', 'adsr', { a: 0.4, d: 0.5, s: 0.8, r: 1.2 }], ['vca', 'vca', { level: 1 }], ['chorus', 'chorus', { mode: 0, rate: 0.5, depth: 0.6, mix: 0.5 }],
        ['plate', 'plate', { dry: 1, wet: 0.45, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in vcf.lpf>vca.in keys.gate>env.gate env.env>vca.cv
       vca.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r chorus.outl>scope.ch1 chorus.outr>scope.ch2`),
  },
  {
    name: 'Jet flanger loop', category: 'Effects & textures',
    desc: 'The drum loop through CHORUS in Flanger mode with strong feedback: a slow, whooshing jet sweep across the beat, in stereo. Hold any key to play the loop. Turn Feedback down for a subtler effect.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['chorus', 'chorus', { mode: 1, rate: 0.12, depth: 0.9, fb: 0.75, mix: 0.5 }],
        OUT, SCOPE],
      `keys.gate>smp.gate smp.out>chorus.l chorus.outl>out.l chorus.outr>out.r chorus.outl>scope.ch1 chorus.outr>scope.ch2`),
  },
  {
    name: 'Phaser keys', category: 'Keys & plucks',
    desc: 'An FM electric-piano-like tone from MACRO, swirling through CHORUS in Phaser mode, the classic sound of 1970s keyboards. Play chords and slow phrases.',
    patch: build(
      [KEYS, ['ep', 'macro', { model: 2, harm: 0.15, timbre: 0.3, morph: 0, decay: 0.7, color: 0.4 }],
        ['chorus', 'chorus', { mode: 2, rate: 0.3, depth: 0.7, fb: 0.5, mix: 0.5 }], OUT, SCOPE],
      `keys.voct>ep.voct keys.gate>ep.trig ep.out>chorus.l chorus.outl>out.l chorus.outr>out.r chorus.outl>scope.ch1`),
  },
  {
    name: 'Pumping sidechain', category: 'Bands & grooves',
    desc: 'The pumping sound of dance music. A held MACRO chord goes through COMP, and KICK is patched into COMP\'s Sidechain, so the chord ducks on every kick and swells back before the next. Press Run on EUCLID. The GR meter shows how far COMP turns the chord down; turn Release to change the swing of the pump.',
    patch: build(
      [['euclid', 'euclid', { bpm: 124, len1: 16, hits1: 4, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['kick', 'kick'], ['hat', 'hat', { decay: 0.25 }],
        ['chord', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.45, morph: 0.4 }],
        ['comp', 'comp', { thresh: -16, ratio: 8, att: 0.002, rel: 0.18 }], ['mix', 'mix', { ...MIX0, l1: 0.85, l2: 0.35, l3: 0.7, master: 0.7 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out3>hat.trig chord.out>comp.l kick.out>comp.sc
       kick.out>mix.i1 hat.out>mix.i2 comp.outl>mix.i3 mix.out>out.l mix.out>scope.ch1 comp.gr>scope.ch2`),
  },
  {
    name: 'Glued drum bus', category: 'Drums & percussion',
    desc: 'COMP across a whole drum mix: a moderate ratio and a 20 ms attack let each hit\'s click through, then hold the body of the kit together, with Makeup bringing the level back up. Press Run on EUCLID, and compare by turning Ratio down to 1:1, which switches the compression off.',
    patch: build(
      [['euclid', 'euclid', { bpm: 96, len1: 16, hits1: 5, rot1: 0, len2: 16, hits2: 2, rot2: 4, len3: 16, hits3: 9, rot3: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.7, l3: 0.45, master: 0.65 }],
        ['comp', 'comp', { thresh: -20, ratio: 4, att: 0.02, rel: 0.15, makeup: 2 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out2>snare.trig euclid.out3>hat.trig kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3
       mix.out>comp.l comp.outl>out.l mix.out>scope.ch1 comp.outl>scope.ch2`),
  },
  {
    name: 'Sync lead', category: 'Leads',
    desc: 'The tearing hard-sync lead. Two VCOs follow KEYS: the low one (Master) is never heard, it only restarts the other through its Sync input on every cycle. A fast envelope into the synced VCO\'s FM sweeps its pitch up and down, and since the cycle keeps restarting at the master\'s pitch, you hear the harmonics scream instead of the note bending. Turn the synced VCO\'s Freq for different vowels.',
    patch: build(
      [KEYS, ['mst', 'vco', { freq: -12 }], ['slv', 'vco', { freq: 7, fm: 0.28 }], ['sweep', 'adsr', { a: 0.001, d: 0.7, s: 0.15, r: 0.4 }],
        ['vcf', 'vcf', { cutoff: 4200, res: 0.12 }], ['env', 'adsr', { a: 0.004, d: 0.3, s: 0.75, r: 0.3 }], ['vca', 'vca', { level: 1 }],
        ['dly', 'delay', { time: 0.32, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>mst.voct keys.voct>slv.voct mst.sin>slv.sync keys.gate>sweep.gate keys.gate>env.gate sweep.env>slv.fm
       slv.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l mst.sin>scope.ch1 slv.saw>scope.ch2`),
  },
  {
    name: 'Poly cable pad', category: 'Pads & strings',
    desc: 'Chords with one voice chain. The thick cables from KEYS P V/O and P Gate are polyphonic: they carry four voices at once, so the single VCO, VCF, ADSR and VCA each run four voices, and VCA Out sums them into the reverb. Hold three or four keys. A mono cable, like the LFO into the VCF, reaches every voice.',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.4 }], ['vcf', 'vcf', { cutoff: 1400, res: 0.25, cv: 0.3 }], ['env', 'adsr', { a: 0.25, d: 0.8, s: 0.7, r: 1.2 }],
        ['vca', 'vca', { level: 0.45 }], ['lfo', 'lfo', { rate: 0.3 }], ['chorus', 'chorus'], ['plate', 'plate', { dry: 0.8, wet: 0.45, size: 0.7 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff lfo.sin>vcf.cutoff
       vca.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'Poly PWM strings', category: 'Pads & strings',
    desc: 'Chords: KEYS is in Poly mode, so each held key gets one of four voices, each with its own VCO, ADSR and VCA, mixed together. Each VCO plays its pulse wave, and one slow LFO moves all four pulse widths through their PW inputs: the shimmering PWM string sound. Hold three or four keys at once.',
    patch: build(
      [['keys', 'keys', { poly: 1 }], ['lfo', 'lfo', { rate: 0.7 }], ...strings.mods, ['mix', 'mix', { l1: 0.55, l2: 0.55, l3: 0.55, l4: 0.55, master: 0.36 }],
        ['vcf', 'vcf', { cutoff: 2600, res: 0.1 }], ['plate', 'plate', { dry: 0.8, wet: 0.5, size: 0.75, decay: 0.7 }], OUT, SCOPE],
      `${strings.wires} mix.out>vcf.in vcf.lpf>plate.l plate.l>out.l plate.r>out.r vco1.sqr>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'MIDI poly keys', category: 'Keys & plucks',
    desc: 'Play chords from a MIDI keyboard. MIDI-CV is in Poly mode and gives each held note its own voice: a saw VCO and a plucky ADSR on a VCA. The four are mixed, filtered and widened by CHORUS. The mod wheel opens the filter (MIDI-CV Mod into VCF Cut) and pitch bend bends every voice. Needs a MIDI keyboard and a browser with Web MIDI, such as Chrome, Edge or Firefox.',
    patch: build(
      [['midi', 'midicv', { poly: 1 }], ...midiKeys.mods, ['mix', 'mix', { l1: 0.55, l2: 0.55, l3: 0.55, l4: 0.55, master: 0.36 }],
        ['vcf', 'vcf', { cutoff: 1400, res: 0.2, cv: 0.5 }], ['chorus', 'chorus', { mix: 0.45 }], ['plate', 'plate', { dry: 0.9, wet: 0.35 }], OUT, SCOPE],
      `${midiKeys.wires} midi.mod>vcf.cutoff mix.out>vcf.in vcf.lpf>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r
       mix.out>scope.ch1 midi.mod>scope.ch2`),
  },
  {
    name: 'MIDI mono lead', category: 'Leads',
    desc: 'A lead for a MIDI keyboard, with all of its controllers patched. MIDI-CV in Mono mode plays the VCO; the mod wheel fades in vibrato (an LFO through a VCA whose CV is the wheel, into VCO FM), pressure (aftertouch) opens the filter, and pitch bend bends the note by two semitones. Needs a MIDI keyboard and a browser with Web MIDI.',
    patch: build(
      [['midi', 'midicv'], ['lfo', 'lfo', { rate: 5.5 }], ['vib', 'vca', { level: 1 }], ['vco', 'vco', { fm: 0.03 }],
        ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.45 }], ['env', 'adsr', { a: 0.01, d: 0.4, s: 0.7, r: 0.35 }], ['vca', 'vca', { level: 0.7 }],
        ['dly', 'delay', { time: 0.38, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `midi.v1>vco.voct midi.g1>env.gate lfo.sin>vib.in midi.mod>vib.cv vib.out>vco.fm midi.pres>vcf.cutoff
       vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l midi.mod>scope.ch1 midi.pres>scope.ch2`),
  },
  {
    name: 'Note-synced wobble', category: 'Bass',
    desc: 'A wobble bass whose wobble starts afresh on every note: SEQ-8\'s Gate goes into the LFO\'s Reset input as well as the ADSR, so each note gets the same filter sweep from the top, however long the LFO cycle. Press Run on SEQ-8, then pull the Reset cable out to hear the wobble drift against the notes.',
    patch: build(
      [['seq', 'seq', { bpm: 100, len: 0.8, p0: -12, p1: -12, p2: 0, p3: -12, p4: -9, p5: -12, p6: -5, p7: -7, g0: 1, g1: 0, g2: 1, g3: 1, g4: 1, g5: 0, g6: 1, g7: 1 }],
        ['lfo', 'lfo', { rate: 3.3 }], ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.6, cv: 0.55, drive: 0.3 }],
        ['env', 'adsr', { a: 0.003, d: 0.25, s: 0.8, r: 0.08 }], ['vca', 'vca', { level: 0.5 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate seq.gate>lfo.reset lfo.saw>vcf.cutoff vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv
       vca.out>out.l lfo.saw>scope.ch1 seq.gate>scope.ch2`),
  },
  {
    name: 'Random decay plucks', category: 'Generative',
    desc: 'Every note rings for a different time. S&H takes a new random voltage on each SEQ-8 gate, ATTEN scales it to about ±2 V, and that goes into ADSR\'s D CV input: each volt doubles the Decay, so notes come out anywhere from clipped to long and ringing. Press Run on SEQ-8.',
    patch: build(
      [['seq', 'seq', { bpm: 132, len: 0.3, p0: 0, p1: 7, p2: 12, p3: 3, p4: 10, p5: 7, p6: 15, p7: 5, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.4 }], ['vco', 'vco', { freq: 0 }], ['vcf', 'vcf', { cutoff: 1500, res: 0.3, cv: 0.35 }],
        ['env', 'adsr', { a: 0.001, d: 0.18, s: 0, r: 0.2 }], ['vca', 'vca', { level: 0.6 }], ['plate', 'plate', { dry: 0.85, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate seq.gate>sh.trig1 sh.out1>atten.in1 atten.out1>env.dcv atten.out1>env.rcv
       vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r atten.out1>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Bar looper', category: 'Sequences & arpeggios',
    desc: 'Build a track out of loops. CLOCK runs a SEQ-3x8 bass line, and its ÷4 output (once a bar) clocks LOOPER, so every press of Rec waits for the next bar line. Press Run on CLOCK, press Rec on LOOPER, wait a bar or two, and press Rec again: the loop closes on the bar and plays. Now change the sequence or the VCO Freq, press Rec to overdub the new part over the old, and Rec again to stop adding.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }],
        ['seq', 'seq3', { thru: 1, a0: 0, a1: 0.5, a2: 0.25, a3: 0, a4: 0.4167, a5: 0.25, a6: 0.5833, a7: 0.2917 }],
        ['vco', 'vco', { freq: -12, pw: 0.3 }], ['vcf', 'vcf', { cutoff: 700, res: 0.45, cv: 0.4 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.2, r: 0.12 }],
        ['vca', 'vca', { level: 0.55 }], ['loop', 'looper'], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.5 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d4>loop.clk seq.cv1>vco.voct seq.trig>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>loop.l loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r loop.outl>scope.ch1 clock.d4>scope.ch2`),
  },
  {
    name: 'Timed loop canon', category: 'Sequences & arpeggios',
    desc: 'LOOPER on autopilot: press Run on CLOCK and the patch records, replays and overdubs by itself, in two-bar sections. A second SEQ-3x8, SONG, steps once every two bars (CLOCK ÷8): its row 2 switches the live voice on and off through the MUTE VCA, and its row 1 transposes the riff. The same ÷8 gate presses LOOPER Rec. Bars 1–2 record the riff, bars 3–4 replay it alone, bars 5–6 add the riff a fourth higher, 7–8 replay both, then a fifth and an octave join in. Fade lets the oldest layers die away, so the canon keeps changing. Turn SONG\'s knobs to change the plan.',
    patch: build(
      [['clock', 'clock', { bpm: 116 }],
        ['seq', 'seq3', { thru: 0, a0: 0, a1: 0.2917, a2: 0.5, a3: 0.2917, a4: 0.4167, a5: 0.2917, a6: 0.125, a7: 0.2917 }],
        ['song', 'seq3', { range: 0, snap: 1, a0: 0, a1: 0, a2: 0.04167, a3: 0.04167, a4: 0.05833, a5: 0.05833, a6: 0.1, a7: 0.1,
          b0: 1, b1: 0, b2: 1, b3: 0, b4: 1, b5: 0, b6: 1, b7: 0 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['vco', 'vco', { pw: 0.35 }], ['vcf', 'vcf', { cutoff: 1600, res: 0.3, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.22, s: 0, r: 0.15 }],
        ['vca', 'vca', { level: 0.32 }], ['mute', 'vca'], ['loop', 'looper', { fade: 0.7 }], ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d8>song.clk clock.reset>song.reset clock.run>song.run clock.d8>loop.rec
       seq.cv1>add.i1 song.cv1>add.i2 add.out>vco.voct seq.trig>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>mute.in song.cv2>mute.cv mute.out>loop.l loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r
       loop.outl>scope.ch1 song.cv2>scope.ch2`),
  },
  {
    name: 'Turing melody', category: 'Generative',
    desc: 'Press Run on CLOCK. TURING invents an eight-step melody and repeats it, flipping a step now and then (Change 8%), so the tune slowly drifts. QUANT keeps it in A minor pentatonic, and its Gate output decides which steps play. Turn Change to 0 to lock a phrase you like, up to 50% for constant surprise, and Length for longer or shorter loops.',
    patch: build(
      [['clock', 'clock', { bpm: 104 }], ['tur', 'turing', { len: 8, change: 0.08, range: 2 }], ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { pw: 0.3 }], ['vcf', 'vcf', { cutoff: 1100, res: 0.35, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.35, s: 0.2, r: 0.3 }],
        ['vca', 'vca', { level: 0.6 }], ['dly', 'delay', { time: 0.43, fb: 0.35, mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `clock.x2>tur.clk tur.cv>quant.in quant.out>vco.voct tur.gate>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r tur.cv>scope.ch1 tur.gate>scope.ch2`),
  },
  {
    name: 'Turing bass and lead', category: 'Generative',
    desc: 'Two TURING random loopers on one CLOCK: a four-step bass on quarter notes and a sixteen-step lead on sixteenths, both in A minor pentatonic. The lead plays its Gate steps and a soft hi-hat plays its Inv steps, so the two always interlock. Press Run on CLOCK, then turn each Change knob to let one part wander while the other stays locked.',
    patch: build(
      [['clock', 'clock', { bpm: 100 }],
        ['bass', 'turing', { len: 4, change: 0.03, range: 1 }], ['qb', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }], ['vcob', 'vco', { freq: -24 }],
        ['vcfb', 'vcf', { cutoff: 500, res: 0.3, cv: 0.35 }], ['envb', 'adsr', { a: 0.003, d: 0.3, s: 0.5, r: 0.15 }], ['vcab', 'vca', { level: 0.6 }],
        ['lead', 'turing', { len: 16, change: 0.06, range: 1.5 }], ['ql', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }], ['vcol', 'vco'],
        ['vcfl', 'vcf', { cutoff: 1500, res: 0.25, cv: 0.35 }], ['envl', 'adsr', { a: 0.002, d: 0.15, s: 0, r: 0.12 }], ['vcal', 'vca', { level: 0.45 }],
        ['noise', 'noise'], ['envh', 'adsr', { a: 0.001, d: 0.04, s: 0, r: 0.03 }], ['vcah', 'vca', { level: 0.12 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.8, l3: 0.6, l4: 0, master: 0.8 }], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.5 }], OUT, SCOPE],
      `clock.x1>bass.clk bass.cv>qb.in qb.out>vcob.voct bass.gate>envb.gate bass.inv>envb.gate vcob.saw>vcfb.in vcfb.lpf>vcab.in envb.env>vcab.cv envb.env>vcfb.cutoff
       clock.x4>lead.clk lead.cv>ql.in ql.out>vcol.voct lead.gate>envl.gate vcol.sqr>vcfl.in vcfl.lpf>vcal.in envl.env>vcal.cv envl.env>vcfl.cutoff
       lead.inv>envh.gate noise.white>vcah.in envh.env>vcah.cv
       vcab.out>mix.i1 vcal.out>mix.i2 vcah.out>mix.i3 mix.out>plate.l plate.l>out.l plate.r>out.r bass.cv>scope.ch1 lead.cv>scope.ch2`),
  },
  {
    name: 'Mic filter sweep', category: 'Effects & textures',
    desc: 'Your voice or instrument through a resonant filter swept by a slow LFO, then a stereo echo and reverb. Put on headphones, press On on INPUT and allow the microphone. Turn Res up for a vocal wah, and the LFO Rate for the sweep speed.',
    patch: build(
      [['mic', 'input', { on: 0, gain: 1.5 }], ['vcf', 'vcf', { cutoff: 900, res: 0.6 }], ['lfo', 'lfo', { rate: 0.3, amp: 0.7 }],
        ['ddl', 'ddl', {}], ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>vcf.in lfo.tri>vcf.cutoff vcf.lpf>ddl.inl ddl.outl>plate.l ddl.outr>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 vcf.lpf>scope.ch2`),
  },
  {
    name: 'Mic looper', category: 'Effects & textures',
    desc: 'Loop your own voice or instrument. Put on headphones, press On on INPUT and allow the microphone. Press Rec on LOOPER, sing or play a phrase, and press Rec again: it repeats at exactly that length. Press Rec to add harmonies on top, Stop to pause and Clear to start over.',
    patch: build(
      [['mic', 'input', { on: 0 }], ['loop', 'looper', { fade: 0.9 }], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.6 }], OUT, SCOPE],
      `mic.l>loop.l mic.r>loop.r loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 loop.outl>scope.ch2`),
  },
  {
    name: 'Voice-played synth', category: 'Effects & textures',
    desc: 'Make sounds and a synth answers. FOLLOW turns the microphone level into an envelope that opens the synth\'s filter and VCA, and each new sound picks a random note in A minor pentatonic through S&H. Hum, clap or tap the desk. Put on headphones, press On on INPUT and allow the microphone. Raise FOLLOW Threshold if background noise triggers notes.',
    patch: build(
      [['mic', 'input', { on: 0, gain: 1.5 }], ['fol', 'follow', { gain: 2, thresh: 1.5, att: 0.005, rel: 0.25 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.25 }], ['quant', 'quant', { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { pw: 0.35 }], ['vcf', 'vcf', { cutoff: 400, res: 0.4, cv: 0.5 }], ['vca', 'vca', { level: 0.5 }],
        ['dly', 'delay', { time: 0.35, fb: 0.3, mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>fol.in fol.gate>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in
       fol.env>vca.cv fol.env>vcf.cutoff vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r mic.l>scope.ch1 fol.env>scope.ch2`),
  },
  {
    name: 'Granular shimmer', category: 'Effects & textures',
    desc: 'Play the keys: GRAIN records the voice and turns it into a cloud of grains an octave up, while a slow LFO drifts the grains through the last few seconds. Hold a chord, then press Freeze on GRAIN and keep the cloud going while you play on top. Turn Size down for glitter, Density up for a smooth wash, and Pitch to 0 or −12 for a darker cloud.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1600, res: 0.2 }], ['env', 'adsr', { a: 0.02, d: 0.5, s: 0.5, r: 0.8 }], ['vca', 'vca', { level: 0.6 }],
        ['lfo', 'lfo', { rate: 0.07 }], ['atten', 'atten', { att1: 0.4 }],
        ['grain', 'grain', { pos: 0.3, size: 0.2, density: 24, pitch: 12, spray: 0.25, spread: 0.7, mix: 0.5 }],
        ['plate', 'plate', { dry: 0.8, wet: 0.45, size: 0.75, decay: 0.75 }], OUT, SCOPE],
      `keys.voct>vco.voct keys.gate>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>grain.l
       lfo.sin>atten.in1 atten.out1>grain.pos grain.l>plate.l grain.r>plate.r plate.l>out.l plate.r>out.r vca.out>scope.ch1 grain.l>scope.ch2`),
  },
  {
    name: 'Mic grains', category: 'Effects & textures',
    desc: 'Your voice or instrument as a granular cloud. Put on headphones, press On on INPUT and allow the microphone. Speak or play, then press Freeze on GRAIN to hold those seconds and play with Position, Pitch and Size. A clock into Trig adds rhythmic stutters: press Run on CLOCK. Turn Mix down to hear yourself through the grains.',
    patch: build(
      [['mic', 'input', { on: 0 }], ['clock', 'clock', { bpm: 96 }],
        ['grain', 'grain', { pos: 0.15, size: 0.09, density: 14, pitch: 0, spray: 0.35, spread: 0.8, mix: 0.85 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>grain.l mic.r>grain.r clock.x4>grain.trig grain.l>plate.l grain.r>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 grain.l>scope.ch2`),
  },
  {
    name: 'Live keys looper', category: 'Effects & textures',
    desc: 'Loop what you play. A soft KEYS voice goes through LOOPER into the reverb. Press Rec, play a phrase, press Rec again: the phrase repeats at exactly the length you played. Press Rec to overdub harmonies, and turn Fade down so older layers fade as you add new ones. Stop rewinds and Clear starts over.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1800, res: 0.15 }], ['env', 'adsr', { a: 0.01, d: 0.6, s: 0.4, r: 0.6 }], ['vca', 'vca', { level: 0.6 }],
        ['loop', 'looper', { fade: 0.85 }], ['plate', 'plate', { dry: 0.8, wet: 0.5, size: 0.7, decay: 0.65 }], OUT, SCOPE],
      `keys.voct>vco.voct keys.gate>env.gate vco.tri>vcf.in vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>loop.l
       loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r vca.out>scope.ch1 loop.outl>scope.ch2`),
  },
];
