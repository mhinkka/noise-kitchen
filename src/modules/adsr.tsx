// ADSR: attack-decay-sustain-release envelope generator.
import { useRef } from 'react';
import { AdsrCurve, OVERSHOOT, PEAK } from '../audio/adsrCurve';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useVoices } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow, prepareCanvas } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** The stage CV inputs; their times are capped at MAX_TIME seconds. */
const CV_INPUTS = ['acv', 'dcv', 'scv', 'rcv'];
const MAX_TIME = 30;

/** Envelope audio. Public so its panel can read where the envelope is. */
export class AdsrAudio extends AudioModule {
  private readonly src: ConstantSourceNode;
  /** What is scheduled, for telling where the envelope is. */
  private readonly curve = new AdsrCurve();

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
  level() { return this.curve.valueAt(this.ctx.currentTime) / PEAK; }

  /** Where the envelope is now, or null when it is idle (no note yet, or a release that has died away). */
  position() { return this.curve.positionAt(this.ctx.currentTime); }

  /** Idle once its last release, or a decay to nothing under a held key, has died away and no note is due. */
  idleAt(now: number) { return this.curve.idleAt(now); }

  private attack(t: number) {
    const p = this.src.offset, s = Math.min(1, Math.max(0, this.params.s + this.cv('scv') / 10));
    this.curve.forget(this.ctx.currentTime);
    const { v0, A, D, S, tc } = this.curve.attack(t, this.time('a'), this.time('d'), s * PEAK);
    p.cancelScheduledValues(t);
    p.setValueAtTime(v0, t);
    p.setTargetAtTime(OVERSHOOT, t, tc);
    p.setTargetAtTime(S, t + A, D / 3);
    this.host.stirred(this.id);
  }

  private release(t: number) {
    const p = this.src.offset, r = this.curve.release(t, this.time('r'));
    if (!r) return;
    p.cancelScheduledValues(t);
    p.setValueAtTime(r.v, t);
    p.setTargetAtTime(0, t, r.R / 3);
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

/** The envelope screen: the shape set by the knobs, and a dot riding it for every note that sounds. */
function EnvelopeView() {
  const { mod } = usePanel();
  const voices = useVoices<AdsrAudio>();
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
    // Each voice's place: the x of its stage, at the level it is actually putting out
    g.fillStyle = '#fff';
    g.shadowColor = TRACE;
    g.shadowBlur = 8;
    for (const m of voices()) {
      const pos = m.position();
      if (!pos) continue;
      const x = pos.stage === 'held'
        ? Math.min(pos.t / env.total, env.held + env.plateau * (1 - Math.exp(-Math.max(0, pos.t - A - D))))
        : env.held + env.plateau + Math.min(pos.t / env.total, 1 - env.held - env.plateau);
      g.beginPath(); g.arc(x * W, y(m.level()), 3, 0, Math.PI * 2); g.fill();
    }
    g.shadowBlur = 0;
  });
  return <canvas ref={cv} className="scope env" aria-label="Envelope shape" />;
}

function AdsrPanel() {
  const voices = useVoices<AdsrAudio>();
  return <>
    <EnvelopeView />
    <Knobs><K p="a" /><K p="d" /><K p="s" /><K p="r" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="acv" /><J p="dcv" /><J p="scv" /><J p="rcv" /></Ins>
    <PortRow><Ins cols={1}><J p="gate" /></Ins><LabeledLed label="Level" get={() => Math.max(0, ...voices().map(v => v.level()))} /><Outs cols={1}><J p="env" out /></Outs></PortRow>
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
