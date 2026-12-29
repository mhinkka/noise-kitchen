// MIX-8: eight-channel stereo mixer with level and pan CV, mute and solo, and two aux send/return loops. A thick cable at a channel's Lvl or Pan
// input gives every note there a level and a place of its own; the mix is one signal as ever (decision 214).
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { clamp, param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** The channels of the mixer. */
export const CH = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const LOOPS = ['a', 'b'] as const;
type Loop = typeof LOOPS[number];
/** Meter range in decibels below full scale (±5 V). */
const METER_DB = 48;

/** The jacks of a channel, by what their ids begin with. */
const JACKS = ['l', 'r', 'lc', 'pc'] as const;
type Jack = typeof JACKS[number];
/** The channel a jack belongs to, or undefined for the others. */
const channelOf = (port: string) => /^(?:l|r|lc|pc)([1-8])$/.exec(port)?.[1];

/** One note on its way through a channel, or everything there while its CVs are thin: its level and its place. */
interface Path { level: GainNode; cv: GainNode; pan: StereoPannerNode; normal: GainNode }
/** What a channel begins with, made again when the number of notes it takes apart changes: its jacks, and a path for each note. */
interface Front { jacks: Record<Jack, AudioNode>; paths: Path[]; nodes: AudioNode[] }
/** One channel: its front, and what is after the paths come together. */
interface Strip { front: Front; mute: GainNode; sends: Record<Loop, GainNode>; meter: AnalyserNode }

/** Builds a stereo pair of inputs (R copies L while empty) into merge; returns the copy's gain. channel: which of theirs. */
function stereoInto(merge: ChannelMergerNode, normal: GainNode, inL: AudioNode, inR: AudioNode, channel = 0) {
  inL.connect(merge, channel, 0);
  inR.connect(merge, channel, 1);
  inL.connect(normal, channel).connect(merge, 0, 1);
  return normal;
}

/** Mixer audio. Public so the panel can read the meters. */
export class Mix8Audio extends AudioModule {
  private readonly strips: Strip[] = [];
  private readonly returns: Record<Loop, { gain: GainNode; normal: GainNode }>;
  private readonly master: GainNode;
  private readonly outMeters: AnalyserNode[];
  private readonly buf = new Float32Array(256);

  /** Builds the eight channels, the two aux loops and the master bus. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const bus = this.gain(1);
    const auxBus = { a: this.gain(1), b: this.gain(1) };
    CH.forEach(c => {
      const mute = this.gain(1), sends = { a: this.gain(0), b: this.gain(0) };
      mute.connect(bus);
      LOOPS.forEach(x => mute.connect(sends[x]).connect(auxBus[x])); // post-fader sends
      this.strips.push({ front: this.front(c, 1, mute), mute, sends, meter: this.analyser(mute, this.buf.length) });
    });
    this.returns = {} as Mix8Audio['returns'];
    LOOPS.forEach(x => {
      const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
      auxBus[x].connect(split);
      this.output(`s${x}l`, this.gain(1)); this.output(`s${x}r`, this.gain(1));
      split.connect(this.outputNode(`s${x}l`)!, 0);
      split.connect(this.outputNode(`s${x}r`)!, 1);
      const merge = this.merger(), normal = stereoInto(merge, this.gain(1), this.input(`r${x}l`), this.input(`r${x}r`));
      const gain = this.gain(0);
      merge.connect(gain).connect(bus);
      this.returns[x] = { gain, normal };
    });
    this.master = this.gain(0);
    const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    bus.connect(this.master).connect(split);
    const outL = this.output('outl', this.gain(1)), outR = this.output('outr', this.gain(1));
    split.connect(outL, 0); split.connect(outR, 1);
    this.outMeters = [this.analyser(outL, this.buf.length), this.analyser(outR, this.buf.length)];
    this.updateAll();
  }

  private merger() { return this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: 2 })); }

  /** Makes the front of channel c for n notes, ending in to. */
  private front(c: number, n: number, to: AudioNode): Front {
    const nodes: AudioNode[] = [], mine = <T extends AudioNode>(x: T) => { nodes.push(x); return x; };
    const gain = (g: number) => mine(this.gain(g)), P = this.params;
    const jacks = {} as Front['jacks'], from = {} as Front['jacks'];
    for (const j of JACKS) {
      // One path takes a jack as any input does, so that a stereo signal in one cable still passes
      const wide = n > 1 ? this.channelJack(n) : undefined;
      jacks[j] = mine(wide?.jack ?? this.gain(1));
      from[j] = wide ? mine(wide.split) : jacks[j];
    }
    const paths = Array.from({ length: n }, (_, i): Path => {
      const level = gain(this.isPatched('lc' + c) ? 0 : P['lvl' + c]), cv = gain(P['lvl' + c] / 10), merge = mine(this.merger());
      const pan = mine(this.own(new StereoPannerNode(this.ctx, { pan: P['pan' + c] })));
      const normal = stereoInto(merge, gain(this.isPatched('r' + c) ? 0 : 1), from.l, from.r, i);
      merge.connect(level).connect(pan).connect(to);
      from.lc.connect(cv, i).connect(level.gain);
      from.pc.connect(gain(0.2), i).connect(pan.pan); // ±5 V pans fully left or right
      return { level, cv, pan, normal };
    });
    return { jacks, paths, nodes };
  }

  /** A thick cable at Lvl or Pan takes its channel apart, and without one it is whole again. The engine has pulled its cables, which all change with it. */
  setInputChannels(port: string, n: number) {
    const c = channelOf(port), s = c && this.strips[+c - 1];
    if (!s || s.front.paths.length === n) return;
    for (const x of s.front.nodes) { x.disconnect(); this.disown(x); }
    s.front = this.front(+c, n, s.mute);
  }

  inputNode(port: string) {
    const c = channelOf(port);
    return c ? this.strips[+c - 1].front.jacks[port.slice(0, -1) as Jack] : super.inputNode(port);
  }

  /** Peak level of channel c (1–8) after its fader, 0–1 on a decibel scale. */
  channelMeter(c: number) { return this.peak(this.strips[c - 1].meter); }

  /** Peak level of the left (0) or right (1) master output, 0–1 on a decibel scale. */
  outMeter(side: number) { return this.peak(this.outMeters[side]); }

  protected onParam(k: string) {
    if (k.startsWith('mute') || k.startsWith('solo')) this.updateMutes();
    else this.updateAll();
  }

  protected onPatched(port: string, on: boolean) {
    const m = /^r(\d)$/.exec(port);
    if (m) for (const x of this.strips[+m[1] - 1].front.paths) this.smooth(x.normal.gain, on ? 0 : 1);
    const r = /^r([ab])r$/.exec(port);
    if (r) this.smooth(this.returns[r[1] as Loop].normal.gain, on ? 0 : 1);
    if (/^lc\d$/.test(port)) this.updateAll();
  }

  private updateAll() {
    const P = this.params;
    this.strips.forEach((s, i) => {
      const c = i + 1, lvl = P['lvl' + c];
      // With Level CV patched the channel is a VCA: 10 V gives the knob's level, 0 V silence
      for (const x of s.front.paths) {
        this.smooth(x.level.gain, this.isPatched('lc' + c) ? 0 : lvl);
        this.smooth(x.cv.gain, lvl / 10);
        this.smooth(x.pan.pan, P['pan' + c]);
      }
      LOOPS.forEach(x => this.smooth(s.sends[x].gain, P[x + c]));
    });
    LOOPS.forEach(x => this.smooth(this.returns[x].gain.gain, P['ret' + x]));
    this.smooth(this.master.gain, P.master);
    this.updateMutes();
  }

  /** Mutes muted channels and, while any channel is soloed, every channel that is not. */
  private updateMutes() {
    const P = this.params, anySolo = CH.some(c => P['solo' + c] >= 0.5);
    this.strips.forEach((s, i) => {
      const c = i + 1, on = P['mute' + c] < 0.5 && (!anySolo || P['solo' + c] >= 0.5);
      this.smooth(s.mute.gain, on ? 1 : 0);
    });
  }

  private peak(a: AnalyserNode) {
    a.getFloatTimeDomainData(this.buf);
    let pk = 0;
    for (const v of this.buf) pk = Math.max(pk, Math.abs(v));
    return clamp((20 * Math.log10(pk / 5 + 1e-6) + METER_DB) / METER_DB, 0, 1);
  }
}

const chParams = CH.flatMap(c => [
  param('lvl' + c, `Level ${c}`, 0, 1, 0.8),
  param('pan' + c, `Pan ${c}`, -1, 1, 0, { fmt: v => (Math.abs(v) < 0.005 ? 'C' : v < 0 ? `L ${Math.round(-v * 100)}` : `R ${Math.round(v * 100)}`) }),
  param('a' + c, `Aux A ${c}`, 0, 1, 0),
  param('b' + c, `Aux B ${c}`, 0, 1, 0),
  toggle('mute' + c, `Mute ${c}`),
  toggle('solo' + c, `Solo ${c}`),
]);

const mix8: ModuleSpec = {
  def: {
    type: 'mix8', name: 'MIX-8', full: 'Stereo mixer', hp: 61, color: moduleColor('mix8'),
    // A channel takes the notes of its cables apart only for a level or a place of their own: their sum sounds the same otherwise, for less work
    apartBy: input => { const c = channelOf(input); return c ? ['lc' + c, 'pc' + c] : []; },
    openedBy: input => { const c = channelOf(input); return c && 'lc' + c; },
    params: [
      ...chParams,
      param('reta', 'Ret A', 0, 1, 0.8), param('retb', 'Ret B', 0, 1, 0.8), param('master', 'Master', 0, 1, 0.8),
    ],
    inputs: [
      ...CH.flatMap(c => [port('l' + c, 'L'), port('r' + c, 'R'), port('lc' + c, 'Lvl', 'cv'), port('pc' + c, 'Pan', 'cv')]),
      port('ral', 'Ret A L'), port('rar', 'Ret A R'), port('rbl', 'Ret B L'), port('rbr', 'Ret B R'),
    ],
    outputs: [port('sal', 'Snd A L'), port('sar', 'Snd A R'), port('sbl', 'Snd B L'), port('sbr', 'Snd B R'), port('outl', 'Out L'), port('outr', 'Out R')],
  },
  doc: {
    purpose: 'An eight-channel stereo mixer with pan, mutes and effect sends.',
    about: 'An eight-channel stereo mixer in the style of a studio console, after a VCV "8 track, 2 loops, CV controlled" mixer. Each channel has a stereo input, Level and Pan with their own CV inputs, two aux sends, Mute and Solo, and a level light. Two send/return loops let you share effects such as DELAY and PLATE between channels, and the master section has the return levels, a master level, meters and the stereo output. A thick cable at a channel’s Lvl or Pan input works on each note of a chord by itself.',
    params: {
      ...Object.fromEntries(CH.flatMap(c => [
        ['lvl' + c, `Channel ${c} level. With the Lvl CV input patched it sets how far 10 V opens the channel.`],
        ['pan' + c, `Channel ${c} position between the left and right outputs; the Pan CV input adds to it.`],
        ['a' + c, `How much of channel ${c} (after its level and pan) goes to send A, for an effect such as DELAY.`],
        ['b' + c, `How much of channel ${c} (after its level and pan) goes to send B, for an effect such as PLATE.`],
        ['mute' + c, `Silences channel ${c}, including its sends.`],
        ['solo' + c, `Plays only the soloed channels: while any channel is soloed, every other one is silenced.`],
      ])),
      reta: 'Level of return A in the mix.',
      retb: 'Level of return B in the mix.',
      master: 'Overall level of the stereo output.',
    },
    inputs: {
      ...Object.fromEntries(CH.flatMap(c => [
        ['l' + c, `Channel ${c} left input. If R is empty, it feeds both sides (mono).`],
        ['r' + c, `Channel ${c} right input.`],
        ['lc' + c, `Channel ${c} level CV: while patched, 0 V silences the channel and 10 V gives the Level knob's setting, like a VCA.`],
        ['pc' + c, `Channel ${c} pan CV, added to the Pan knob: +5 V moves it fully right, −5 V fully left.`],
      ])),
      ral: 'Return A left, from the effect patched to send A. If Ret A R is empty, it feeds both sides.',
      rar: 'Return A right.',
      rbl: 'Return B left, from the effect patched to send B. If Ret B R is empty, it feeds both sides.',
      rbr: 'Return B right.',
    },
    outputs: {
      sal: 'Send A left: the sum of the channels’ Aux A sends. Patch it into an effect and the effect into Ret A.',
      sar: 'Send A right.',
      sbl: 'Send B left: the sum of the channels’ Aux B sends.',
      sbr: 'Send B right.',
      outl: 'Mix left output. Patch it into AUDIO L.',
      outr: 'Mix right output. Patch it into AUDIO R.',
    },
    usage: [
      'Patch each sound into a channel’s L input (and R for stereo sources), and Out L and Out R into AUDIO L and R.',
      'Balance the channels with Level, place them with Pan, and use M and S to mute or solo.',
      'For a shared reverb, patch Snd B L and R into PLATE L and R (Dry at 0, Wet up), PLATE outputs into Ret B L and R, then turn up Aux B on the channels that should have reverb.',
    ],
    tips: [
      'Patch an LFO into a channel’s Pan input for auto-panning.',
      'Patch an ADSR into a channel’s Lvl input to use the channel as a VCA. With thick cables, from KEYS P V/Oct and P Gate, it is one for every note.',
      'The sends follow the channel’s level, pan and mute, so turning a channel down also turns down its echo and reverb.',
    ],
  },
  audio: Mix8Audio,
};

export default mix8;
