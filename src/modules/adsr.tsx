// ADSR: attack-decay-sustain-release envelope generator.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow, prepareCanvas } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** Peak level in volts. The attack aims past it at OVERSHOOT for an analog-style curve. */
const PEAK = 10, OVERSHOOT = 12;
/** The stage CV inputs; their times are capped at MAX_TIME seconds. */
const CV_INPUTS = ['acv', 'dcv', 'scv', 'rcv'];
const MAX_TIME = 30;
/** A decay or release this many times its length is over: the level is then 78 dB down, below anything that is heard. */
const FADED = 3;

/** Where a sounding envelope is: its stage and the seconds since that stage's gate edge. */
export interface EnvPosition { stage: 'held' | 'released'; t: number }

/** The scheduled curve, kept analytically so a new gate can start from the exact current level. */
interface Curve {
  on: boolean;
  tOn: number; v0: number; A: number; D: number; S: number; tc: number; // current note: start, start level, stage times
  tOff: number; vOff: number; R: number; // its release
  pOff: number; pV: number; pR: number; // the release of the note before, still fading when a new gate is scheduled ahead
}

/** Envelope audio. Public so its panel can read the current level. */
export class AdsrAudio extends AudioModule {
  private readonly src: ConstantSourceNode;
  private readonly c: Curve = { on: false, tOn: -1, v0: 0, A: 0.01, D: 0.3, S: 6, tc: 0.01, tOff: -1, vOff: 0, R: 0.5, pOff: -1, pV: 0, pR: 0.5 };

  private readonly cvs = new Map<string, AnalyserNode>();
  private readonly probe = new Float32Array(32);

  /** Creates the envelope with its gate input, stage CV inputs and envelope output. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.src = this.output('env', this.constant(0));
    this.gateInput('gate', (on, t) => (on ? this.attack(t) : this.release(t)));
    for (const p of CV_INPUTS) this.input(p);
  }

  /** The stage CVs are only listened to while they are patched, as there is an envelope for every voice of a song. */
  protected onPatched(port: string, on: boolean) {
    if (on && CV_INPUTS.includes(port) && !this.cvs.has(port)) this.cvs.set(port, this.analyser(this.inputNode(port)!, 32));
  }

  /** The voltage now at a stage's CV input, 0 when unpatched. */
  private cv(port: string) {
    if (!this.isPatched(port)) return 0;
    this.cvs.get(port)!.getFloatTimeDomainData(this.probe);
    const v = this.probe[this.probe.length - 1];
    return Number.isFinite(v) ? Math.max(-5, Math.min(5, v)) : 0;
  }

  /** A stage time from its knob and CV input: each volt doubles it. */
  private time(k: 'a' | 'd' | 'r') { return Math.min(MAX_TIME, Math.max(this.params[k] * 2 ** this.cv(k + 'cv'), 0.001)); }

  /** The envelope's current level, 0–1. */
  level() { return this.valueAt(this.ctx.currentTime) / PEAK; }

  /** Where the envelope is now, or null when it is idle (no note yet, or a release that has died away). */
  position(): EnvPosition | null {
    const c = this.c, t = this.ctx.currentTime;
    const released = (t0: number, R: number) => (t - t0 < R * 2 ? { stage: 'released' as const, t: t - t0 } : null);
    if (c.tOn < 0) return null;
    if (t < c.tOn) return c.pOff >= 0 && t >= c.pOff ? released(c.pOff, c.pR) : null;
    if (c.tOff >= c.tOn && t >= c.tOff) return released(c.tOff, c.R);
    return { stage: 'held', t: t - c.tOn };
  }

  /** Idle once its last release, or a decay to nothing under a held key, has died away and no note is due. */
  idleAt(now: number) {
    const c = this.c;
    if (c.tOn < 0) return true;
    if (now < c.tOn) return false; // a note is due
    return c.tOff >= c.tOn ? now > c.tOff + c.R * FADED : c.S === 0 && now > c.tOn + c.A + c.D * FADED;
  }

  private valueAt(t: number) {
    const c = this.c;
    const rel = (t0: number, v: number, R: number) => v * Math.exp(-((t - t0) * 3) / R);
    if (t < c.tOn) return c.pOff >= 0 && t >= c.pOff ? rel(c.pOff, c.pV, c.pR) : 0;
    if (c.tOff >= c.tOn && t >= c.tOff) return rel(c.tOff, c.vOff, c.R);
    const dt = t - c.tOn;
    if (dt < c.A) return OVERSHOOT - (OVERSHOOT - c.v0) * Math.exp(-dt / c.tc);
    return c.S + (PEAK - c.S) * Math.exp(-((dt - c.A) * 3) / c.D);
  }

  private attack(t: number) {
    const c = this.c, P = this.params, p = this.src.offset;
    const v0 = Math.min(PEAK - 0.1, this.valueAt(t));
    Object.assign(c, { pOff: c.tOff, pV: c.vOff, pR: c.R });
    const S = Math.min(1, Math.max(0, P.s + this.cv('scv') / 10));
    Object.assign(c, { on: true, tOn: t, v0, A: this.time('a'), D: this.time('d'), S: S * PEAK });
    c.tc = c.A / Math.log((OVERSHOOT - v0) / (OVERSHOOT - PEAK));
    p.cancelScheduledValues(t);
    p.setValueAtTime(v0, t);
    p.setTargetAtTime(OVERSHOOT, t, c.tc);
    p.setTargetAtTime(c.S, t + c.A, c.D / 3);
    this.host.stirred(this.id);
  }

  private release(t: number) {
    const c = this.c, p = this.src.offset;
    if (!c.on) return;
    const v = this.valueAt(t);
    Object.assign(c, { on: false, tOff: t, vOff: v, R: this.time('r') });
    if (c.tOn > t) c.tOn = t;
    p.cancelScheduledValues(t);
    p.setValueAtTime(v, t);
    p.setTargetAtTime(0, t, c.R / 3);
  }
}

const TRACE = '#ffd54a';

/**
 * Lays out the envelope the knobs describe on a time axis: attack, decay, a sustain plateau that
 * stands for the held key, then release. Returns the x position (0–1) of each stage boundary
 * and a function giving the level (0–1) at any x, shaped like the generated curve.
 */
function envelopeShape(A: number, D: number, S: number, R: number) {
  const hold = Math.max(0.2, 0.25 * (A + D + R)); // width of the plateau, in seconds
  const total = A + D + hold + R;
  const tc = A / Math.log(OVERSHOOT / (OVERSHOOT - PEAK)); // the attack's time constant, as in AdsrAudio
  const held = (t: number) => (t < A ? (OVERSHOOT - OVERSHOOT * Math.exp(-t / tc)) / PEAK : S + (1 - S) * Math.exp(-((t - A) * 3) / D));
  const vOff = held(A + D + hold);
  const level = (x: number) => {
    const t = x * total;
    return t < A + D + hold ? held(t) : vOff * Math.exp(-((t - A - D - hold) * 3) / R);
  };
  return { total, held: (A + D) / total, plateau: hold / total, level };
}

/** The envelope screen: the shape set by the knobs, and a dot riding it while a note sounds. */
function EnvelopeView() {
  const { mod } = usePanel();
  const audio = useAudio<AdsrAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const c = prepareCanvas(cv.current);
    if (!c) return;
    const { g, W, H } = c, P = mod.params, pad = 4;
    drawGrid(g, W, H, 8, 4);
    const A = Math.max(P.a, 0.001), D = Math.max(P.d, 0.001), R = Math.max(P.r, 0.001);
    const env = envelopeShape(A, D, P.s, R);
    const y = (v: number) => H - pad - v * (H - 2 * pad);
    // The shape
    g.strokeStyle = g.shadowColor = TRACE;
    g.lineWidth = 1.6;
    g.shadowBlur = 6;
    g.beginPath();
    for (let x = 0; x <= W; x++) { const v = env.level(x / W); if (x) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); }
    g.stroke();
    g.shadowBlur = 0;
    // Where the key is let go
    g.strokeStyle = '#ffd54a55';
    g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo((env.held + env.plateau) * W, 0); g.lineTo((env.held + env.plateau) * W, H); g.stroke();
    g.setLineDash([]);
    // The live position: the x of its stage, at the level the module is actually putting out
    const m = audio(), pos = m?.position();
    if (!m || !pos) return;
    const x = pos.stage === 'held'
      ? Math.min(pos.t / env.total, env.held + env.plateau * (1 - Math.exp(-Math.max(0, pos.t - A - D))))
      : env.held + env.plateau + Math.min(pos.t / env.total, 1 - env.held - env.plateau);
    g.fillStyle = '#fff';
    g.shadowColor = TRACE;
    g.shadowBlur = 8;
    g.beginPath(); g.arc(x * W, y(m.level()), 3, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
  });
  return <canvas ref={cv} className="scope env" aria-label="Envelope shape" />;
}

function AdsrPanel() {
  const audio = useAudio<AdsrAudio>();
  return <>
    <EnvelopeView />
    <Knobs><K p="a" /><K p="d" /><K p="s" /><K p="r" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="acv" /><J p="dcv" /><J p="scv" /><J p="rcv" /></Ins>
    <PortRow><Ins cols={1}><J p="gate" /></Ins><LabeledLed label="Level" get={() => audio()?.level() ?? 0} /><Outs cols={1}><J p="env" out /></Outs></PortRow>
  </>;
}

const adsr: ModuleSpec = {
  def: {
    type: 'adsr', name: 'ADSR', full: 'Envelope', hp: 10, color: moduleColor('adsr'), poly: true,
    params: [
      param('a', 'Attack', 0.001, 5, 0.01, { exp: true, fmt: sec }),
      param('d', 'Decay', 0.001, 5, 0.3, { exp: true, fmt: sec }),
      param('s', 'Sustain', 0, 1, 0.6),
      param('r', 'Release', 0.001, 8, 0.5, { exp: true, fmt: sec }),
    ],
    inputs: [port('gate', 'Gate', 'gate'), port('acv', 'A', 'cv'), port('dcv', 'D', 'cv'), port('scv', 'S', 'cv'), port('rcv', 'R', 'cv')],
    outputs: [port('env', 'Env', 'cv')],
  },
  doc: {
    purpose: 'Shapes each note over time: attack, decay, sustain and release.',
    about: 'An envelope generator. When its Gate goes high, it rises and falls through four stages: Attack, Decay, Sustain and Release. It produces a 0–10 V shape that opens a VCA or a filter, giving every note its contour. The screen draws the shape the knobs set: the flat part stands for the held key, the dashed line marks letting go, and a dot follows the envelope while a note plays.',
    params: {
      a: 'Attack: how long the envelope takes to rise to full level after the gate opens. Short for plucks and drums, long for swelling pads.',
      d: 'Decay: how long it takes to fall from the peak down to the sustain level.',
      s: 'Sustain: the level held while the key stays down. At zero, the note dies away even if you hold the key.',
      r: 'Release: how long the envelope takes to fade to zero after the key is let go.',
    },
    inputs: {
      gate: 'Triggers the envelope. Takes the Gate output of KEYS or SEQ-8, or any other signal: a voltage counts as a gate while it is above 1 V (it closes again below 0.1 V), so an LFO Sqr makes a rhythmic envelope. With several cables, any rising gate retriggers it, and it releases when every gate is low. Gates read from voltage can land up to about 25 ms late.',
      acv: 'Attack time CV. Read when the gate opens: each volt doubles the Attack time, each negative volt halves it.',
      dcv: 'Decay time CV. Read when the gate opens: each volt doubles the Decay time. Patch KEYS Vel here so harder notes ring longer.',
      scv: 'Sustain CV. Read when the gate opens: adds a tenth of its voltage to the Sustain level (5 V adds half of full level).',
      rcv: 'Release time CV. Read when the gate closes: each volt doubles the Release time. A random voltage from S&H here gives every note a different tail.',
    },
    outputs: {
      env: 'The envelope, 0–10 V. The screen and the Level light show it. Patch it into VCA CV, VCF Cutoff, or VCO FM.',
    },
    usage: [
      'Patch KEYS Gate into Gate and Env into VCA CV.',
      'Hold a key: you hear Attack, then Decay to the Sustain level. Let go: you hear Release.',
      'Ctrl or ⌘ drag from the Env output to add a second cable, for example into VCF Cutoff.',
    ],
    tips: [
      'Organ: Attack and Release near zero, Sustain full.',
      'Pluck: Attack near zero, Sustain at zero, medium Decay and Release.',
      'Pad: long Attack and Release, high Sustain.',
    ],
  },
  audio: AdsrAudio,
  Panel: AdsrPanel,
};

export default adsr;
