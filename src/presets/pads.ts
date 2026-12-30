// Built-in instruments, Pads & strings: pads and strings.
import { toneFrame } from '../core/waveFrame';
import { build } from '../presetKit';
import { KEYS, KEYS_AT, OUT, SCOPE, MIX0, touch } from './parts';
import type { Preset } from './index';

/** The cables of the solo strings: two saws, filtered and shaped by an envelope and the velocity, through CHORUS and PLATE. */
const BOWED = `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in vcf.lpf>vca.in keys.pg>env.gate env.env>vca.cv
  vca.out>vel.in keys.pvel>vel.cv vel.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r chorus.outl>scope.ch1 chorus.outr>scope.ch2`;

/** The waves of Rising tide: the even overtones come in, and the higher ones grow. */
const TIDE = [0, 0.25, 0.5, 0.75, 1].map(t => toneFrame(Array.from({ length: 6 + 42 * t }, (_, i) => (i % 2 ? t : 1) * (i + 1) ** (1.2 * t - 2.2))));

/** The built-in instruments in the category Pads & strings. */
export const PADS: Preset[] = [
  {
    name: 'String pad', category: 'Pads & strings', gm: 50,
    desc: 'Wide detuned saws that fade in slowly and linger, with vibrato and a long echo tail. It plays chords.',
    patch: build(
      [KEYS, ['vco1', 'vco', { fine: -0.12, fm: 0.05 }], ['vco2', 'vco', { fine: 0.12, fm: 0.05 }], ['lfo', 'lfo', { rate: 4.8, amp: 0.06 }],
        ['vcf', 'vcf', { cutoff: 2200, res: 0.08, cv: 0.12 }],
        ['env', 'adsr', { a: 0.7, d: 1.2, s: 0.85, r: 1.6 }], ['vca', 'vca'], touch(0.44), ['dly', 'delay', { time: 0.42, fb: 0.5, mix: 0.35 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct lfo.tri>vco1.fm lfo.tri>vco2.fm vco1.saw>vcf.in vco2.saw>vcf.in vcf.lpf>vca.in
       vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Plate shimmer', category: 'Pads & strings',
    desc: 'A soft two-oscillator pad with a slow attack, washed through a large, gently moving PLATE reverb in stereo.\n\n' +
      '**Play:** play a chord and press **Freeze** on PLATE to hold it, then play over it.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12, fine: 0.08 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.35 }],
        ['vcf', 'vcf', { cutoff: 1400, res: 0.15, cv: 0.2 }], ['env', 'adsr', { a: 0.35, d: 0.8, s: 0.7, r: 1.2 }], ['vca', 'vca', { level: 0.55 }],
        ['plate', 'plate', { dry: 0.7, wet: 0.65, size: 0.8, decay: 0.7, predelay: 0.03, vhigh: 5000, inlow: 80, mspeed: 0.4, mdepth: 0.7 }],
        OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.tri>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>plate.l
       plate.l>out.l plate.r>out.r keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff plate.l>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Macro chords', category: 'Pads & strings',
    desc: 'MACRO in its Chord model plays a minor seventh chord from every key, with a slow LFO morphing the wave, through a VCA and the PLATE reverb in stereo.\n\n' +
      '**Try:**\n- Turn **Harmonics** to change the chord.\n- Turn **Timbre** for its inversion.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 6, harm: 0.4, timbre: 0.3, morph: 0.55, mcv: 0.5 }], ['lfo', 'lfo', { rate: 0.12, amp: 0.8 }],
        ['env', 'adsr', { a: 0.25, d: 0.6, s: 0.8, r: 1.2 }], ['vca', 'vca', { level: 0.6 }],
        ['plate', 'plate', { dry: 0.6, wet: 0.45, size: 0.7, decay: 0.65, vhigh: 6000 }], OUT, SCOPE],
      `keys.pv>osc.voct lfo.tri>osc.morph osc.out>vca.in keys.pg>env.gate env.env>vca.cv vca.out>plate.l
       plate.l>out.l plate.r>out.r vca.out>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Mirrored filters', category: 'Pads & strings',
    desc: 'One LFO is split by ATTEN into two opposite copies: channel 1 sweeps the left filter up while channel 2, inverted, sweeps the right one down, so the sound swirls between the speakers.\n\n' +
      '**Try:**\n- Turn the **Offsets** to move both sweeps.\n- Turn the **Attens** to change their depth.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.6 }],
        ['lfo', 'lfo', { rate: 0.35, amp: 1 }], ['atten', 'atten', { att1: 0.6, off1: 0.5, att2: -0.6, off2: 0.5 }],
        ['vcfl', 'vcf', { cutoff: 500, res: 0.45, cv: 0.5 }], ['vcfr', 'vcf', { cutoff: 500, res: 0.45, cv: 0.5 }],
        ['env', 'adsr', { a: 0.08, d: 0.5, s: 0.8, r: 0.8 }], ['vcal', 'vca', { level: 0.65 }], ['vcar', 'vca', { level: 0.65 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcfl.in mix.out>vcfr.in
       lfo.tri>atten.in1 atten.out1>vcfl.cutoff atten.out2>vcfr.cutoff vcfl.lpf>vcal.in vcfr.lpf>vcar.in
       keys.pg>env.gate env.env>vcal.cv env.env>vcar.cv vcal.out>out.l vcar.out>out.r atten.out1>scope.ch1 atten.out2>scope.ch2`),
  },
  {
    name: 'Auto-pan pad', category: 'Pads & strings',
    desc: 'Three oscillators on three MIX-8 channels, each opened by one ADSR through the channels\' Lvl CV inputs, so the mixer is also the VCA.\n\n' +
      'Channel 1 sits left, channel 2 right, and an LFO on channel 3\'s Pan input sweeps the upper octave from side to side. Send B adds a PLATE reverb.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.1 }], ['vco3', 'vco', { freq: 12, fine: -0.05 }],
        ['vcf', 'vcf', { cutoff: 1200, res: 0.2 }], ['lfo', 'lfo', { rate: 0.25, amp: 1 }], ['env', 'adsr', { a: 0.4, d: 0.6, s: 0.8, r: 1.2 }],
        ['mixer', 'mix8', { lvl1: 0.7, pan1: -0.7, b1: 0.3, lvl2: 0.7, pan2: 0.7, b2: 0.3, lvl3: 0.55, b3: 0.35, retb: 0.5, master: 0.3 }],
        ['plate', 'plate', { dry: 0, wet: 1, size: 0.7, decay: 0.55 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct keys.pv>vco3.voct keys.pg>env.gate
       vco1.saw>vcf.in vcf.lpf>mixer.l1 vco2.tri>mixer.l2 vco3.sin>mixer.l3 lfo.sin>mixer.pc3
       env.env>mixer.lc1 env.env>mixer.lc2 env.env>mixer.lc3
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Tape chorus', category: 'Pads & strings',
    desc: 'A keyboard pad through DDL-2 in Dual mode with short times in Tape mode.\n\n' +
      'A slow LFO moves both delay times in opposite directions (Time CV R follows Time CV L, with its knob reversed), bending the pitch of the two sides apart for a wide, warbling stereo chorus.\n\n' +
      '**Try:** press **Loop** to freeze a chord.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: -12, fine: 0.06 }], ['vcf', 'vcf', { cutoff: 1600, res: 0.15 }],
        ['env', 'adsr', { a: 0.25, d: 0.5, s: 0.8, r: 0.9 }], ['vca', 'vca', { level: 0.75 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.8, l2: 0.6, master: 1 }],
        ['lfo', 'lfo', { rate: 0.7, amp: 1 }],
        ['echo', 'ddl', { mode: 0, time: 0.3356, tl: 0.07, tr: -0.07, fb: 0.15, mix: 0.5 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct keys.pg>env.gate vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in
       vcf.lpf>vca.in env.env>vca.cv vca.out>echo.inl lfo.sin>echo.tl
       echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.outr>scope.ch2`),
  },
  {
    name: 'Lag envelope swell', category: 'Pads & strings',
    desc: 'SLEW as an envelope: the KEYS gate goes into In 1, so Out 1 rises slowly while a key is held and falls slowly when it is let go.\n\n' +
      'That opens the VCA in place of an ADSR, with Rise as the attack and Fall as the release. Channel 2, fed the same gate through the normalled In 2, has exponential shape and different times and sweeps the filter.\n\n' +
      '**Play:** play slow chords.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12, fine: 0.1 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.7, l2: 0.4 }],
        ['slew', 'slew', { rise1: 1.2, fall1: 2.5, rise2: 2.5, fall2: 1.5, shape2: 1 }],
        ['vcf', 'vcf', { cutoff: 300, res: 0.25, cv: 0.4 }], ['vca', 'vca', { level: 0.55 }],
        ['plate', 'plate', { dry: 0.7, wet: 0.45, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.tri>mix.i2 mix.out>vcf.in vcf.lpf>vca.in
       keys.pg>slew.in1 slew.out1>vca.cv slew.out2>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r
       slew.out1>scope.ch1 slew.out2>scope.ch2`),
  },
  {
    name: 'Notch phaser pad', category: 'Pads & strings',
    desc: 'SVF\'s Notch output removes a band of frequencies, and an LFO slowly sweeps that band up and down. The moving gap in the spectrum gives a swirling, phaser-like pad.\n\n' +
      '**Try:**\n- Turn **Res** for a narrower notch.\n- Try the **BP** output for a vocal sweep instead.',
    patch: build(
      [KEYS, ['vco1', 'vco', { fine: -0.1 }], ['vco2', 'vco', { fine: 0.1 }], ['noise', 'noise', { level: 0.3 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.6, l3: 0.15 }],
        ['env', 'adsr', { a: 0.4, d: 0.6, s: 0.85, r: 1.2 }], ['vca', 'vca', { level: 0.7 }],
        ['lfo', 'lfo', { rate: 0.15, amp: 1 }], ['svf', 'svf', { cutoff: 800, res: 0.45, cv: 0.55 }],
        ['plate', 'plate', { dry: 0.7, wet: 0.4, size: 0.65, decay: 0.6 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 noise.pink>mix.i3 mix.out>vca.in
       keys.pg>env.gate env.env>vca.cv vca.out>svf.in lfo.tri>svf.cut svf.notch>plate.l plate.l>out.l plate.r>out.r
       svf.notch>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Choir pad', category: 'Pads & strings', gm: 53,
    desc: 'A looping “aah” choir sample, faded in and out by an ADSR through the VCA and softened by the filter, with a long echo. It plays chords: each key has a voice of its own.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 1.4, level: 0.9 }, 'builtin:vox'], ['vcf', 'vcf', { cutoff: 2400, res: 0.1 }],
        ['env', 'adsr', { a: 0.45, d: 0.8, s: 0.85, r: 1.3 }], ['vca', 'vca'], touch(2), ['dly', 'delay', { time: 0.38, fb: 0.45, mix: 0.3 }], OUT, SCOPE],
      `keys.pv>smp.voct keys.pg>smp.gate keys.pg>env.gate smp.out>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv
       vel.out>dly.in dly.out>out.l vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Chorus strings', category: 'Pads & strings', gm: 49,
    desc: 'Two slightly detuned saws with a slow attack, made wide and lush by CHORUS in stereo and a plate reverb.\n\n' +
      '**Play:** hold chords.\n\n' +
      '**Try:** switch CHORUS to **Flanger** or **Phaser** to compare the three effects on the same sound.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.08 }], ['vcf', 'vcf', { cutoff: 2500, res: 0.1 }],
        ['env', 'adsr', { a: 0.4, d: 0.5, s: 0.8, r: 1.2 }], ['vca', 'vca'], touch(0.41), ['chorus', 'chorus', { mode: 0, rate: 0.5, depth: 0.6, mix: 0.5 }],
        ['plate', 'plate', { dry: 1, wet: 0.45, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>vcf.in vco2.saw>vcf.in vcf.lpf>vca.in keys.pg>env.gate env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv
       vel.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r chorus.outl>scope.ch1 chorus.outr>scope.ch2`),
  },
  {
    name: 'Poly cable pad', category: 'Pads & strings', gm: 91,
    desc: 'Chords with one voice chain.\n\n' +
      'The thick cables from KEYS P V/O and P Gate are polyphonic: they carry four voices at once, so the single VCO, VCF, ADSR and VCA each run four voices. P Vel carries how hard each key was struck to the second VCA, whose Out sums the voices into the chorus and reverb. A mono cable, like the LFO into the VCF, reaches every voice.\n\n' +
      '**Play:** hold three or four keys.',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.4 }], ['vcf', 'vcf', { cutoff: 1400, res: 0.25, cv: 0.3 }], ['env', 'adsr', { a: 0.25, d: 0.8, s: 0.7, r: 1.2 }],
        ['vca', 'vca', { level: 0.45 }], touch(), ['lfo', 'lfo', { rate: 0.3 }], ['chorus', 'chorus'], ['plate', 'plate', { dry: 0.8, wet: 0.45, size: 0.7 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff lfo.sin>vcf.cutoff
       vca.out>vel.in keys.pvel>vel.cv vel.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vel.out>scope.ch2`),
  },
  {
    name: 'Poly PWM strings', category: 'Pads & strings', gm: 51,
    desc: 'Chords on poly cables: each held key gets one of four voices.\n\n' +
      'The VCO plays its pulse wave, and one slow LFO moves the pulse width of every voice through the PW input: the shimmering PWM string sound.\n\n' +
      '**Play:** hold three or four keys at once.',
    patch: build(
      [KEYS_AT(-1), ['lfo', 'lfo', { rate: 0.7 }], ['vco', 'vco', { pw: 0.5, pwm: 0.55 }], ['env', 'adsr', { a: 0.35, d: 0.6, s: 0.85, r: 1.4 }],
        ['vca', 'vca', { level: 0.8 }], touch(0.25), ['vcf', 'vcf', { cutoff: 2600, res: 0.1 }], ['plate', 'plate', { dry: 0.8, wet: 0.5, size: 0.75, decay: 0.7 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate lfo.sin>vco.pw vco.sqr>vca.in env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv
       vel.out>vcf.in vcf.lpf>plate.l plate.l>out.l plate.r>out.r vel.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Synth violin', category: 'Pads & strings', gm: 41,
    desc: 'Chorus strings with a quick attack, for melodies: it keeps up with fast notes.\n\n' +
      '**Try:** turn **Attack** on ADSR up for slower, softer bowing.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.08 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6, poly: 1 }], ['vcf', 'vcf', { cutoff: 2100, res: 0.1 }],
        ['env', 'adsr', { a: 0.05, d: 0.4, s: 0.75, r: 0.3 }], ['vca', 'vca', { level: 1 }], touch(), ['chorus', 'chorus', { mode: 0, rate: 0.5, depth: 0.6, mix: 0.5 }],
        ['plate', 'plate', { dry: 1, wet: 0.3, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      BOWED),
  },
  {
    name: 'Synth cello', category: 'Pads & strings', gm: 43,
    desc: 'A darker, drier relative of Synth violin, for bass lines and low melodies.\n\n' +
      '**Play:** use the lower octaves.\n\n' +
      '**Try:** turn **Cutoff** up to bring it forward.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.08 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 0.6, poly: 1 }], ['vcf', 'vcf', { cutoff: 750, res: 0.1 }],
        ['env', 'adsr', { a: 0.06, d: 0.6, s: 0.7, r: 0.4 }], ['vca', 'vca', { level: 1 }], touch(), ['chorus', 'chorus', { mode: 0, rate: 0.5, depth: 0.6, mix: 0.5 }],
        ['plate', 'plate', { dry: 1, wet: 0.2, size: 0.7, decay: 0.6 }], OUT, SCOPE],
      BOWED),
  },
  {
    name: 'Drifting clouds', category: 'Pads & strings',
    desc: 'A slow, wide pad that never stands still: two WAVEs play the Drift wavetable, whose overtones come and go, and each is moved along it by a slow LFO of its own.\n\n' +
      '**Play:** hold a chord for a long time.\n\n' +
      '**Try:**\n- Choose another wavetable on both, such as **Vowels** or **Notches**.\n- Turn **Rate** on the LFOs for more life.',
    patch: build(
      [KEYS, ['wave1', 'wave', { fine: -0.07, pos: 0.35, pcv: 0.6 }, { built: 'drift' }], ['wave2', 'wave', { fine: 0.07, pos: 0.65, pcv: 0.6 }, { built: 'drift' }],
        ['lfo1', 'lfo', { rate: 0.07, amp: 1 }], ['lfo2', 'lfo', { rate: 0.11, amp: 1 }], ['vcf', 'vcf', { cutoff: 3200, res: 0.1, cv: 0.1 }],
        ['env', 'adsr', { a: 0.8, d: 1, s: 0.85, r: 2 }], ['vca', 'vca', { level: 0.6 }], touch(0.85), ['chorus', 'chorus'],
        ['plate', 'plate', { dry: 0.75, wet: 0.5, size: 0.8, decay: 0.75, vhigh: 6000 }], OUT, SCOPE],
      `keys.pv>wave1.voct keys.pv>wave2.voct lfo1.tri>wave1.pos lfo2.tri>wave2.pos wave1.out>vcf.in wave2.out>vcf.in vcf.lpf>vca.in keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff
       vca.out>vel.in keys.pvel>vel.cv vel.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r lfo1.tri>scope.ch1 vel.out>scope.ch2`),
  },
  {
    name: 'Rising tide', category: 'Pads & strings',
    desc: 'A wide pad with a wavetable of its own, built of overtones in WAVE’s editor: from a hollow tone, as of a clarinet, to a full and bright one. **Unison** makes three voices of each note, spread to both sides.\n\n' +
      '**Play:** hold a chord, and turn **Position** slowly up.\n\n' +
      '**Try:**\n- Press **Edit…** on WAVE to see and change its waves.\n- Draw a line for **Position** along a song, as *Bending light* does.\n- Turn **Detune** for a wider or calmer sound.',
    patch: build(
      [KEYS, ['wave', 'wave', { pos: 0.4, pcv: 0.15, uni: 3, det: 0.18 }, { frames: TIDE }], ['lfo', 'lfo', { rate: 0.09, amp: 0.6 }], ['env', 'adsr', { a: 0.5, d: 1, s: 0.85, r: 1.1 }],
        ['vcal', 'vca', { level: 0.7 }], ['vcar', 'vca', { level: 0.7 }], ['vell', 'vca', { level: 0.7 }], ['velr', 'vca', { level: 0.7 }],
        ['plate', 'plate', { dry: 0.8, wet: 0.4, size: 0.75, decay: 0.7, vhigh: 7000 }], OUT, SCOPE],
      `keys.pv>wave.voct lfo.tri>wave.pos keys.pg>env.gate wave.out>vcal.in wave.out2>vcar.in env.env>vcal.cv env.env>vcar.cv vcal.out>vell.in vcar.out>velr.in keys.pvel>vell.cv keys.pvel>velr.cv
       vell.out>plate.l velr.out>plate.r plate.l>out.l plate.r>out.r vell.out>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Shimmer pad', category: 'Pads & strings',
    desc: 'A pad that rises into a glittering cloud: its echo in the hall climbs an octave each time it goes round.\n\n' +
      'PITCH takes the sound of PLATE, moves it an octave up and sends it back into PLATE through the second channel of MIX, so every round of the reverb is higher than the last.\n\n' +
      '**Play:** one slow chord, then let go and listen.\n\n' +
      '**Try:**\n- MIX **2** sets how much climbs: the higher, the louder and longer the cloud\n- PITCH **Semitones** at 7 stacks fifths instead of octaves, and at −12 the hall sinks',
    patch: build(
      [['about', 'note', { width: 13 }, '# Shimmer\nThe reverb goes round through **PITCH**, an octave up each time.\n\nMIX **2** is how much of it goes round.'], KEYS,
        ['vco', 'vco', { freq: 0, pw: 0.4 }], ['vcf', 'vcf', { cutoff: 700, res: 0.1, cv: 0.25 }], ['env', 'adsr', { a: 0.5, d: 1, s: 0.7, r: 1.4 }], ['vca', 'vca', { level: 0.32 }],
        ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.35 }], ['hall', 'plate', { size: 0.8, decay: 0.75, dry: 0.5, wet: 0.7 }], ['up', 'pitch', { semi: 12, mix: 1, window: 0.08 }], OUT],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>mix.i1
       mix.out>hall.l hall.l>out.l hall.r>out.r hall.l>up.l hall.r>up.r up.outl>mix.i2`),
  },
];
