// Built-in instruments, Effects & textures: effects and textures: sound processed, smeared and turned into atmospheres.
import { build } from '../presetKit';
import { cells, KEYS, OUT, SCOPE, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Effects & textures. */
export const EFFECTS: Preset[] = [
  {
    name: 'Shared hall', category: 'Effects & textures',
    desc: 'An **effect track**: a concert hall that every track of the song can share.\n\n' +
      'Add it as a new track. Every other track then has a slider **→ Shared hall** beside its volume and pan: turn it up to send that track into the hall. ' +
      'One reverb for the whole song takes far less of the processor than one on every track, and it puts the instruments in the same room.\n\n' +
      'RETURN brings in what the tracks send, and PLATE adds only the room, as the tracks themselves are already heard.\n\n' +
      '**Try:** turn PLATE **Size** and **Decay** for a smaller room or a cathedral.',
    patch: build(
      [['ret', 'return'], ['hall', 'plate', { dry: 0, wet: 1, size: 0.8, decay: 0.78, predelay: 0.025, vhigh: 6000, inlow: 120 }], OUT],
      'ret.l>hall.l ret.r>hall.r hall.l>out.l hall.r>out.r'),
  },
  {
    name: 'Shared room', category: 'Effects & textures',
    desc: 'An **effect track**: one real room for the whole song, so that its instruments sound as if they were played together.\n\n' +
      'Add it as a new track. Every other track then has a slider **→ Shared room** beside its volume and pan: a little is enough, about 10 to 30%. ' +
      'Send the drums, the bass and the keys a different amount each, and they stand nearer or further away.\n\n' +
      '**Try:**\n- ROOM **Size** 4 m with **Decay** 0.3 s for a small studio, 20 m with 2 s for a hall.\n- Turn **Damping** down for tiles, up for curtains.',
    patch: build(
      [['ret', 'return'], ['room', 'room', { dry: 0, wet: 1, size: 8, decay: 0.7, dist: 0.5, damp: 0.5, lowcut: 150 }], OUT],
      'ret.l>room.l ret.r>room.r room.l>out.l room.r>out.r'),
  },
  {
    name: 'Shared echo', category: 'Effects & textures',
    desc: 'An **effect track**: an echo that bounces from left to right, for any track of the song to send into.\n\n' +
      'Add it as a new track, then turn up **→ Shared echo** on the tracks that should echo. To keep it in the song’s tempo, add CLOCK and patch its **×1** into **Sync** on DDL-2.\n\n' +
      'RETURN brings in what the tracks send, and DDL-2 in Ping-pong mode plays only the echoes.\n\n' +
      '**Try:** turn **Feedback** for more repeats, or **Time** for longer gaps.',
    patch: build(
      [['ret', 'return'], ['echo', 'ddl', { mode: 1, time: 0.55, fb: 0.45, mix: 1 }], OUT],
      'ret.l>echo.inl ret.r>echo.inr echo.outl>out.l echo.outr>out.r'),
  },
  {
    name: 'Dub filter echo', category: 'Effects & textures',
    desc: 'Short synth stabs from the keyboard go into DDL-2 in Single mode with high feedback.\n\n' +
      'Its Send goes through a second VCF, swept slowly by an LFO, and back into Return, so each repeat is filtered again and the echoes darken and swirl like a dub delay.\n\n' +
      '**Play:** short notes on the keys.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.18, s: 0, r: 0.1 }], ['vca', 'vca', { level: 0.75 }],
        ['echo', 'ddl', { mode: 2, time: 0.6435, fb: 0.7, mix: 0.45 }],
        ['loopf', 'vcf', { cutoff: 1400, res: 0.3, cv: 0.35 }], ['lfo', 'lfo', { rate: 0.12, amp: 0.8 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
       vca.out>echo.inl echo.send>loopf.in loopf.lpf>echo.ret lfo.sin>loopf.cutoff
       echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.send>scope.ch2`),
  },
  {
    name: 'Random filter steps', category: 'Effects & textures',
    desc: 'The sound of old science-fiction computers.\n\n' +
      'S&H samples noise eight times a second and sends each random voltage to the cutoff of a resonant VCF, so the filter jumps to a new place on every step.\n\n' +
      '**Play:** hold a key to hear it.\n\n' +
      '**Try:** turn the LFO **Rate** to change the speed.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: -12 }], ['clock', 'lfo', { rate: 8, amp: 1 }], ['sh', 'sh'],
        ['vcf', 'vcf', { cutoff: 700, res: 0.75, cv: 0.45 }], ['env', 'adsr', { a: 0.01, d: 0.3, s: 0.85, r: 0.4 }], ['vca', 'vca', { level: 0.4 }],
        ['dly', 'delay', { time: 0.25, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.pv>vco.voct vco.saw>vcf.in clock.sqr>sh.trig1 sh.out1>vcf.cutoff vcf.lpf>vca.in
       keys.pg>env.gate env.env>vca.cv vca.out>dly.in dly.out>out.l sh.out1>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'Smooth random', category: 'Effects & textures',
    desc: 'S&H makes a new random voltage every two-thirds of a second, and SLEW turns its jumps into slow curves, so the filter wanders smoothly instead of stepping.\n\n' +
      'SCOPE shows the steps (channel 1) and the smoothed result (channel 2).\n\n' +
      '**Play:** hold a note.\n\n' +
      '**Try:** turn **Rise 1** and **Fall 1** to make the movement lazier or more nervous.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -12 }], ['vco2', 'vco', { freq: -12, fine: 0.12 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.6 }],
        ['clock', 'lfo', { rate: 1.5, amp: 1 }], ['sh', 'sh'], ['slew', 'slew', { rise1: 0.5, fall1: 0.5, shape1: 1 }],
        ['vcf', 'vcf', { cutoff: 650, res: 0.5, cv: 0.45 }], ['env', 'adsr', { a: 0.2, d: 0.5, s: 0.9, r: 1 }], ['vca', 'vca', { level: 0.45 }],
        ['plate', 'plate', { dry: 0.75, wet: 0.35, size: 0.6, decay: 0.55 }], OUT, ['scope', 'scope', { time: 1000 }]],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in vcf.lpf>vca.in
       clock.sqr>sh.trig1 sh.out1>slew.in1 slew.out1>vcf.cutoff keys.pg>env.gate env.env>vca.cv
       vca.out>plate.l plate.l>out.l plate.r>out.r sh.out1>scope.ch1 slew.out1>scope.ch2`),
  },
  {
    name: 'Split-band stereo', category: 'Effects & textures',
    desc: 'One filter, two outputs at once: SVF\'s low-pass goes to the left speaker and its high-pass to the right.\n\n' +
      'A slow LFO sweeps the cutoff, so the sound moves across the stereo field as the split point rises and falls.\n\n' +
      '**Play:** play and hold chords.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.6 }],
        ['env', 'adsr', { a: 0.05, d: 0.5, s: 0.85, r: 0.8 }], ['vca', 'vca', { level: 0.75 }],
        ['lfo', 'lfo', { rate: 0.2, amp: 1 }], ['svf', 'svf', { cutoff: 2000, res: 0.35, cv: 0.5 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vca.in keys.pg>env.gate env.env>vca.cv
       vca.out>svf.in lfo.tri>svf.cut svf.lp>out.l svf.hp>out.r svf.lp>scope.ch1 svf.hp>scope.ch2`),
  },
  {
    name: 'Radio drums', category: 'Effects & textures',
    desc: 'A drum beat as an old pocket radio plays it: EQ cuts away the lows and the highs and pushes the middle forward.\n\n' +
      'TRIGS plays KIT, and both sides of the kit go through EQ. The curve on its panel shows what is left of the sound.\n\n' +
      '**Play:** press **Run** on TRIGS.\n\n' +
      '**Try:**\n- Right-click the name of EQ and choose Bypass to hear the whole kit.\n- Turn **Low cut** slowly down to bring the bass drum back, as dance music does before the beat drops.\n- Turn **Freq 1** to move the peak.',
    patch: build(
      [['trigs', 'trigs', { bpm: 104, ...cells([[0, 7, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], []]) }], ['kit', 'kit'],
        ['eq', 'eq', { cut: 420, f1: 1400, g1: 9, q1: 1.2, lg: -6, hf: 3500, hg: -18, level: 8 }], OUT, SCOPE],
      `trigs.o1>kit.kick trigs.o2>kit.snare trigs.o3>kit.closed kit.l>eq.l kit.r>eq.r eq.outl>out.l eq.outr>out.r kit.l>scope.ch1 eq.outl>scope.ch2`),
  },
  {
    name: 'Robot voice', category: 'Effects & textures',
    desc: 'The choir sample from SAMPLER multiplied by a low, steady VCO sine at about 100 Hz: the voice keeps its vowels but loses its pitch, like a classic science-fiction robot.\n\n' +
      '**Play:** play keys.\n\n' +
      '**Try:** turn the VCO **Freq** for a higher or lower robot.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.2, level: 0.9 }, 'builtin:vox'], ['robot', 'vco', { freq: -16 }], ['ring', 'ring'],
        ['dly', 'delay', { time: 0.18, fb: 0.25, mix: 0.2 }], OUT, SCOPE],
      `keys.pv>smp.voct keys.pg>smp.gate smp.out>ring.a robot.sin>ring.b ring.out>dly.in dly.out>out.l
       ring.out>scope.ch1 smp.out>scope.ch2`),
  },
  {
    name: 'Talking synth', category: 'Effects & textures',
    desc: 'You speak and the synth says it: a vocoder, as on many robot songs. VOCODER takes the words from the microphone and the notes from two saw oscillators, which play chords.\n\n' +
      '**Play:**\n1. Put on headphones, press **On** on INPUT and allow the microphone.\n2. Hold a few keys and speak slowly.\n\n' +
      '**Try:**\n- Turn **Shift** for a mouse or a giant.\n- Press **Hold** in the middle of an “aah”, and play a pad with it.\n- Turn **Consonants** up if the words are hard to understand.',
    patch: build(
      [KEYS, ['mic', 'input', { on: 0, gain: 2 }], ['vco1', 'vco', { freq: -12, fine: -0.06 }], ['vco2', 'vco', { fine: 0.06 }], ['env', 'adsr', { a: 0.01, d: 0.1, s: 1, r: 0.2 }], ['vca', 'vca', { level: 0.5 }],
        ['voc', 'vocoder', { bands: 18, hiss: 0.45 }], ['plate', 'plate', { dry: 0.9, wet: 0.2, size: 0.5 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>vca.in vco2.saw>vca.in keys.pg>env.gate env.env>vca.cv vca.out>voc.carrier mic.l>voc.voice
       voc.out>plate.l plate.l>out.l plate.r>out.r mic.l>scope.ch1 voc.out>scope.ch2`),
  },
  {
    name: 'Singing robot', category: 'Effects & textures',
    desc: 'A robot that sings your chords in a language of its own, with **no microphone**: VOCODER gets its words from other modules.\n\n' +
      'SEQ-3x8 speaks six syllables in eight steps. Its first row picks the vowel of MACRO, from A over E, I and O to U, and SLEW lets one glide into the next. The second row says how long the consonant before it hisses, from a short *t* to a long *sh*. ' +
      'The saw oscillators sing your notes, with a little noise among them so that the consonants can be heard.\n\n' +
      '**Play:** hold a chord. The phrase starts again with the first key.\n\n' +
      '**Try:**\n- Turn the knobs of the first two rows for other words, and switch steps off for pauses.\n- Turn **Shift** on VOCODER for a small robot or a giant.\n- Turn CLOCK **Tempo** down for a slow choir. While a song plays, it speaks in eighth notes of the song.',
    patch: build(
      [KEYS, ['clk', 'clock', { run: 1, bpm: 105 }], ['seq', 'seq3', { track: 0, run: 1, range: 0, snap: 0, a0: 0.25, a1: 0.78, a2: 0.78, a3: 0.5, a4: 0, a5: 0.72, a6: 0.05, a7: 0.05, b0: 0.28, b1: 0, b2: 0, b3: 0.05, b4: 0.3, b5: 0, b6: 0.12, b7: 0, t2: 0, t7: 0 }],
        ['slew', 'slew', { rise1: 0.05, fall1: 0.05 }], ['mouth', 'macro', { model: 7, freq: -12, harm: 0.5, timbre: 0, tcv: 1, morph: 0.05, decay: 0.45, color: 0.3 }],
        ['noise', 'noise', { level: 0.5 }], ['cons', 'adsr', { a: 0.003, d: 0.02, s: 0, r: 0.03 }], ['hiss', 'vca', { level: 2 }],
        ['vco1', 'vco', { freq: -12, fine: -0.06 }], ['vco2', 'vco', { fine: 0.06 }], ['env', 'adsr', { a: 0.01, d: 0.1, s: 1, r: 0.25 }], ['vca', 'vca', { level: 0.5 }],
        ['voc', 'vocoder', { bands: 20, hiss: 0, rel: 0.04, level: 0.5 }], ['dly', 'delay', { time: 0.286, fit: 1, fb: 0.25, mix: 0.15 }], OUT, SCOPE],
      `keys.gate>clk.reset clk.reset>seq.reset clk.x2>seq.clk seq.cv1>slew.in1 slew.out1>mouth.timbre seq.trig>mouth.trig seq.trig>cons.gate seq.cv2>cons.dcv cons.env>hiss.cv noise.white>hiss.in
       mouth.out>voc.voice hiss.out>voc.voice keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>vca.in vco2.saw>vca.in noise.white>vca.in keys.pg>env.gate env.env>vca.cv
       vca.out>voc.carrier voc.out>dly.in dly.out>out.l voc.out>scope.ch1 mouth.out>scope.ch2`),
  },
  {
    name: 'Drums play chords', category: 'Effects & textures',
    desc: 'A drum loop makes your chords dance: VOCODER gives two saw oscillators the changing tone of the drums, so the bass drum brings out the low notes and the hi-hat the brightest edge.\n\n' +
      '**Play:** hold a chord. The loop starts with the first key.\n\n' +
      '**Try:**\n- Turn **Mix** down to hear the drums too.\n- Turn **Release** up for a pulsing pad.\n- Turn **Bands** down to 4 for a rough, old sound.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['vco1', 'vco', { freq: -12, fine: -0.06 }], ['vco2', 'vco', { fine: 0.06 }],
        ['env', 'adsr', { a: 0.01, d: 0.1, s: 1, r: 0.3 }], ['vca', 'vca', { level: 0.5 }], ['voc', 'vocoder', { rel: 0.09, hiss: 0.2, mix: 0.85, level: 2 }],
        ['dly', 'delay', { time: 0.375, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>voc.voice keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>vca.in vco2.saw>vca.in keys.pg>env.gate env.env>vca.cv
       vca.out>voc.carrier voc.out>dly.in dly.out>out.l smp.out>scope.ch1 voc.out>scope.ch2`),
  },
  {
    name: 'Reverse swell', category: 'Effects & textures',
    desc: 'The piano sample played backwards, so each note swells up and stops, with a deep echo.\n\n' +
      '**Try:** the kalimba sample too.',
    patch: build(
      [KEYS, ['smp', 'sampler', { rev: 1, start: 0.35, rel: 0.25, level: 0.9 }, 'builtin:piano'], ['dly', 'delay', { time: 0.5, fb: 0.55, mix: 0.4 }], OUT, SCOPE],
      `keys.pv>smp.voct keys.pg>smp.gate smp.out>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Drum loop auto-wah', category: 'Effects & textures',
    desc: 'FOLLOW turns the loudness of the drum loop into a voltage that opens a resonant SVF band-pass filter, so every hit makes a "wah".\n\n' +
      '**Play:** hold any key to play the loop.\n\n' +
      '**Try:**\n- Turn FOLLOW **Gain** for a stronger sweep.\n- Turn **Release** for a slower one.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['follow', 'follow', { gain: 2, att: 0.003, rel: 0.12 }],
        ['svf', 'svf', { cutoff: 300, res: 0.8, cv: 0.6 }], ['mix', 'mix', { ...MIX0, l1: 0.6, l2: 1, master: 1 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>svf.in smp.out>follow.in follow.env>svf.cut smp.out>mix.i1 svf.bp>mix.i2
       mix.out>out.l mix.out>scope.ch1 follow.env>scope.ch2`),
  },
  {
    name: 'Lo-fi drum loop', category: 'Effects & textures',
    desc: 'The drum loop through FOLD\'s bitcrusher: 6 bits and a 6 kHz sample rate, like an old sampler, with a slow LFO adding a little folding now and then.\n\n' +
      '**Play:** hold any key to play the loop.\n\n' +
      '**Try:** turn **Bits** and **Rate** up to clean it, down to destroy it.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['fold', 'fold', { fold: 0, bits: 6, rate: 6000, cvamt: 0.25 }],
        ['lfo', 'lfo', { rate: 0.2, amp: 1 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>fold.in lfo.tri>fold.cv fold.out>out.l fold.out>scope.ch1`),
  },
  {
    name: 'Jet flanger loop', category: 'Effects & textures',
    desc: 'The drum loop through CHORUS in Flanger mode with strong feedback: a slow, whooshing jet sweep across the beat, in stereo.\n\n' +
      '**Play:** hold any key to play the loop.\n\n' +
      '**Try:** turn **Feedback** down for a subtler effect.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['chorus', 'chorus', { mode: 1, rate: 0.12, depth: 0.9, fb: 0.75, mix: 0.5 }],
        OUT, SCOPE],
      `keys.gate>smp.gate smp.out>chorus.l chorus.outl>out.l chorus.outr>out.r chorus.outl>scope.ch1 chorus.outr>scope.ch2`),
  },
  {
    name: 'Mic filter sweep', category: 'Effects & textures',
    desc: 'Your voice or instrument through a resonant filter swept by a slow LFO, then a stereo echo and reverb.\n\n' +
      '**Play:** put on headphones, press **On** on INPUT and allow the microphone.\n\n' +
      '**Try:**\n- Turn **Res** up for a vocal wah.\n- Turn the LFO **Rate** for the sweep speed.',
    patch: build(
      [['mic', 'input', { on: 0, gain: 1.5 }], ['vcf', 'vcf', { cutoff: 900, res: 0.6 }], ['lfo', 'lfo', { rate: 0.3, amp: 0.7 }],
        ['ddl', 'ddl', {}], ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>vcf.in lfo.tri>vcf.cutoff vcf.lpf>ddl.inl ddl.outl>plate.l ddl.outr>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 vcf.lpf>scope.ch2`),
  },
  {
    name: 'Mic looper', category: 'Effects & textures',
    desc: 'Loop your own voice or instrument.\n\n' +
      '**Play:**\n1. Put on headphones, press **On** on INPUT and allow the microphone.\n2. Press **Rec** on LOOPER, and sing or play a phrase.\n3. Press **Rec** again: it repeats at exactly that length.\n\n' +
      '**Try:**\n- Press **Rec** to add harmonies on top.\n- Press **Stop** to rewind and **Clear** to start over.',
    patch: build(
      [['mic', 'input', { on: 0 }], ['loop', 'looper', { fade: 0.9 }], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.6 }], OUT, SCOPE],
      `mic.l>loop.l mic.r>loop.r loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 loop.outl>scope.ch2`),
  },
  {
    name: 'Voice-played synth', category: 'Effects & textures',
    desc: 'Make sounds and a synth answers.\n\n' +
      'FOLLOW turns the microphone level into an envelope that opens the synth\'s filter and VCA, and each new sound picks a random note through S&H. QUANT moves it to the chord of the song there now, or to C minor pentatonic while the song has none.\n\n' +
      '**Play:** put on headphones, press **On** on INPUT and allow the microphone. Then hum, clap or tap the desk.\n\n' +
      '**Try:** raise FOLLOW **Threshold** if background noise triggers notes.',
    patch: build(
      [['mic', 'input', { on: 0, gain: 1.5 }], ['fol', 'follow', { gain: 2, thresh: 1.5, att: 0.005, rel: 0.25 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.25 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { pw: 0.35 }], ['vcf', 'vcf', { cutoff: 400, res: 0.4, cv: 0.5 }], ['vca', 'vca', { level: 0.5 }],
        ['dly', 'delay', { time: 0.35, fb: 0.3, mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>fol.in fol.gate>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in
       fol.env>vca.cv fol.env>vcf.cutoff vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r mic.l>scope.ch1 fol.env>scope.ch2`),
  },
  {
    name: 'Granular shimmer', category: 'Effects & textures',
    desc: 'GRAIN records the voice from the keys and turns it into a cloud of grains an octave up, while a slow LFO drifts the grains through the last few seconds.\n\n' +
      '**Play:** play the keys. Hold a chord, then press **Freeze** on GRAIN and keep the cloud going while you play on top.\n\n' +
      '**Try:**\n- Turn **Size** down for glitter.\n- Turn **Density** up for a smooth wash.\n- Turn **Pitch** to 0 or −12 for a darker cloud.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1600, res: 0.2 }], ['env', 'adsr', { a: 0.02, d: 0.5, s: 0.5, r: 0.8 }], ['vca', 'vca', { level: 0.6 }],
        ['lfo', 'lfo', { rate: 0.07 }], ['atten', 'atten', { att1: 0.4 }],
        ['grain', 'grain', { pos: 0.3, size: 0.2, density: 24, pitch: 12, spray: 0.25, spread: 0.7, mix: 0.5 }],
        ['plate', 'plate', { dry: 0.8, wet: 0.45, size: 0.75, decay: 0.75 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>grain.l
       lfo.sin>atten.in1 atten.out1>grain.pos grain.l>plate.l grain.r>plate.r plate.l>out.l plate.r>out.r vca.out>scope.ch1 grain.l>scope.ch2`),
  },
  {
    name: 'Mic grains', category: 'Effects & textures',
    desc: 'Your voice or instrument as a granular cloud.\n\n' +
      '**Play:**\n1. Put on headphones, press **On** on INPUT and allow the microphone.\n2. Speak or play.\n3. Press **Freeze** on GRAIN to hold those seconds, and play with **Position**, **Pitch** and **Size**.\n\n' +
      '**Try:**\n- A clock into Trig adds rhythmic stutters: press **Run** on CLOCK.\n- Turn **Mix** down to hear yourself through the grains.',
    patch: build(
      [['mic', 'input', { on: 0 }], ['clock', 'clock', { bpm: 96 }],
        ['grain', 'grain', { pos: 0.15, size: 0.09, density: 14, pitch: 0, spray: 0.35, spread: 0.8, mix: 0.85 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `mic.l>grain.l mic.r>grain.r clock.x4>grain.trig grain.l>plate.l grain.r>plate.r plate.l>out.l plate.r>out.r mic.l>scope.ch1 grain.l>scope.ch2`),
  },
  {
    name: 'Live keys looper', category: 'Effects & textures',
    desc: 'Loop what you play. A soft KEYS voice goes through LOOPER into the reverb.\n\n' +
      '**Play:**\n1. Press **Rec**.\n2. Play a phrase.\n3. Press **Rec** again: the phrase repeats at exactly the length you played.\n\n' +
      '**Try:**\n- Press **Rec** to overdub harmonies, and turn **Fade** down so older layers fade as you add new ones.\n- Press **Stop** to rewind and **Clear** to start over.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1800, res: 0.15 }], ['env', 'adsr', { a: 0.01, d: 0.6, s: 0.4, r: 0.6 }], ['vca', 'vca', { level: 0.35 }],
        ['loop', 'looper', { fade: 0.85 }], ['plate', 'plate', { dry: 0.8, wet: 0.5, size: 0.7, decay: 0.65 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.tri>vcf.in vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>loop.l
       loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r vca.out>scope.ch1 loop.outl>scope.ch2`),
  },
];
