// MIX-8: eight-channel stereo mixer with level and pan CV, mute and solo, and two aux send/return loops.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { clamp, param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { J, K, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CH = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const LOOPS = ['a', 'b'] as const;
type Loop = typeof LOOPS[number];
/** Meter range in decibels below full scale (±5 V). */
const METER_DB = 48;

/** One channel's nodes. */
interface Strip { level: GainNode; cv: GainNode; mute: GainNode; pan: StereoPannerNode; sends: Record<Loop, GainNode>; normal: GainNode; meter: AnalyserNode }

/** Builds a stereo pair of inputs (R copies L while empty) into a merger; returns the merger and the copy's gain. */
function stereoIn(m: { input(p: string): GainNode; gain(g?: number): GainNode; merger(): ChannelMergerNode }, l: string, r: string) {
  const merge = m.merger(), inL = m.input(l), inR = m.input(r), normal = m.gain(1);
  inL.connect(merge, 0, 0);
  inR.connect(merge, 0, 1);
  inL.connect(normal).connect(merge, 0, 1);
  return { merge, normal };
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
    const self = { input: (p: string) => this.input(p), gain: (g = 1) => this.gain(g), merger: () => this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: 2 })) };
    const bus = this.gain(1);
    const auxBus = { a: this.gain(1), b: this.gain(1) };
    CH.forEach(c => {
      const { merge, normal } = stereoIn(self, 'l' + c, 'r' + c);
      const level = this.gain(0), cv = this.gain(0), mute = this.gain(1);
      const pan = this.own(new StereoPannerNode(this.ctx, { pan: this.params['pan' + c] }));
      merge.connect(level).connect(mute).connect(pan).connect(bus);
      this.input('lc' + c).connect(cv).connect(level.gain);
      this.input('pc' + c).connect(this.gain(0.2)).connect(pan.pan); // ±5 V pans fully left or right
      const sends = { a: this.gain(0), b: this.gain(0) };
      LOOPS.forEach(x => pan.connect(sends[x]).connect(auxBus[x])); // post-fader sends
      this.strips.push({ level, cv, mute, pan, sends, normal, meter: this.analyser(pan, this.buf.length) });
    });
    this.returns = {} as Mix8Audio['returns'];
    LOOPS.forEach(x => {
      const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
      auxBus[x].connect(split);
      this.output(`s${x}l`, this.gain(1)); this.output(`s${x}r`, this.gain(1));
      split.connect(this.outputNode(`s${x}l`)!, 0);
      split.connect(this.outputNode(`s${x}r`)!, 1);
      const { merge, normal } = stereoIn(self, `r${x}l`, `r${x}r`);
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
    if (m) this.smooth(this.strips[+m[1] - 1].normal.gain, on ? 0 : 1);
    const r = /^r([ab])r$/.exec(port);
    if (r) this.smooth(this.returns[r[1] as Loop].normal.gain, on ? 0 : 1);
    if (/^lc\d$/.test(port)) this.updateAll();
  }

  private updateAll() {
    const P = this.params;
    this.strips.forEach((s, i) => {
      const c = i + 1, lvl = P['lvl' + c];
      // With Level CV patched the channel is a VCA: 10 V gives the knob's level, 0 V silence
      this.smooth(s.level.gain, this.isPatched('lc' + c) ? 0 : lvl);
      this.smooth(s.cv.gain, lvl / 10);
      this.smooth(s.pan.pan, P['pan' + c]);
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

/** A channel's level light, or a master bar when bar is set. */
function Meter({ get, bar }: { get(): number; bar?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = get();
    if (!el) return;
    if (bar) el.style.height = v * 100 + '%';
    else { el.style.opacity = String(0.1 + 0.9 * v); el.style.background = v > 0.93 ? '#e8423f' : '#3fb950'; }
  });
  return bar ? <div><span ref={ref} /></div> : <span className="m8led" ref={ref} />;
}

function Mix8Panel() {
  const audio = useAudio<Mix8Audio>();
  return (
    <div className="m8">
      {CH.map(c => (
        <div key={c} className="m8ch">
          <div className="m8n">{c}<Meter get={() => audio()?.channelMeter(c) ?? 0} /></div>
          <div className="m8k"><K p={'lvl' + c} size="sm" /><K p={'pan' + c} size="sm" /><K p={'a' + c} size="sm" /><K p={'b' + c} size="sm" /></div>
          <div className="m8b"><T p={'mute' + c} className="tg m8mute" labels={['M', 'M']} /><T p={'solo' + c} className="tg m8solo" labels={['S', 'S']} /></div>
          <div className="m8j"><J p={'l' + c} /><J p={'r' + c} /><J p={'lc' + c} /><J p={'pc' + c} /></div>
        </div>
      ))}
      <div className="m8master">
        <div className="m8mk">
          <K p="reta" size="sm" /><K p="retb" size="sm" />
          <div className="vu m8vu">{[0, 1].map(i => <Meter key={i} bar get={() => audio()?.outMeter(i) ?? 0} />)}</div>
          <K p="master" />
        </div>
        <div className="m8mj">
          <div className="ports outs" style={{ '--c': 4 } as React.CSSProperties}><J p="sal" out /><J p="sar" out /><J p="sbl" out /><J p="sbr" out /></div>
          <div className="ports" style={{ '--c': 4 } as React.CSSProperties}><J p="ral" /><J p="rar" /><J p="rbl" /><J p="rbr" /></div>
          <div className="ports outs" style={{ '--c': 2 } as React.CSSProperties}><J p="outl" out /><J p="outr" out /></div>
        </div>
      </div>
    </div>
  );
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
    about: 'An eight-channel stereo mixer in the style of a studio console, after a VCV "8 track, 2 loops, CV controlled" mixer. Each channel has a stereo input, Level and Pan with their own CV inputs, two aux sends, Mute and Solo, and a level light. Two send/return loops let you share effects such as DELAY and PLATE between channels, and the master section has the return levels, a master level, meters and the stereo output.',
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
      'Patch an ADSR into a channel’s Lvl input to use the channel as a VCA.',
      'The sends follow the channel’s level, pan and mute, so turning a channel down also turns down its echo and reverb.',
    ],
  },
  audio: Mix8Audio,
  Panel: Mix8Panel,
};

export default mix8;
