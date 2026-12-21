// DDL-2: dual clock-syncable delay with Dual, Ping-pong, Single and Cascade modes, after Alright Devices' Chronoblob2.
import { useRef } from 'react';
import { AudioHost } from '../audio/AudioModule';
import { DdlDsp } from '../audio/ddlDsp';
import { DspModule } from '../audio/DspModule';
import { bip, param, pct, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob } from '../core/undoLabels';

const SETTINGS = ['time', 'fb', 'mix', 'tl', 'tr', 'fba', 'mixa', 'mode', 'fade', 'loop'];
/** Input jacks, in the processor's channel order. */
const CHANNELS = ['inl', 'inr', 'tl', 'tr', 'fb', 'mix', 'sync', 'loop', 'ret'];
/** Patched jacks the processor needs to know about, and the setting each one sets. */
const FLAGS: Record<string, string> = { inr: 'inROn', tl: 'tlOn', tr: 'trOn', ret: 'retOn', sync: 'syncOn' };
const MODES = ['Dual', 'Ping', 'Single', 'Casc'];
const MODE_DOCS = [
  'Dual: two delays with shared controls, one for each side. In R is normalled to In L; with Out R empty, both delays are mixed into Out L.',
  'Ping-pong: each delay feeds the other, so echoes bounce between left and right. With In R empty, sound enters on the left only.',
  'Single: one mono delay whose feedback leaves through Send and comes back through Return, so a filter or wavefolder can sit in the loop.',
  'Cascade: as Single, with the second delay (set by Time CV R) inside the feedback loop, for uneven rhythmic repeats. Out R carries the second delay.',
];
/** Clock ratios in sync mode, from the shortest delay to the longest. */
const RATIOS = ['×8', '×6', '×4', '×3', '×2', '×1', '÷2', '÷3', '÷4', '÷8'];
const freeTime = (v: number) => 0.001 * 10000 ** v;
const ratio = (v: number) => RATIOS[Math.round(Math.min(1, Math.max(0, v)) * (RATIOS.length - 1))];

/** Delay audio: a processor with nine input channels and three outputs (L, R, Send). */
class DdlAudio extends DspModule {
  /** Builds the inputs and outputs around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, DdlDsp, 'ddl-delay', CHANNELS.length, SETTINGS, 3);
    CHANNELS.forEach((p, i) => {
      const inp = this.input(p);
      if (p !== 'ret') { inp.connect(this.dspIn, 0, i); return; }
      // Send → other modules → Return closes a loop in the audio graph. Web Audio mutes loops without a
      // DelayNode (Firefox does), so Return passes through the shortest one.
      const d = this.own(new DelayNode(this.ctx, { delayTime: 128 / this.ctx.sampleRate, maxDelayTime: 0.01 }));
      inp.connect(d).connect(this.dspIn, 0, i);
    });
    this.dspOut.connect(this.output('outl', this.gain(1)), 0);
    this.dspOut.connect(this.output('outr', this.gain(1)), 1);
    this.dspOut.connect(this.output('send', this.gain(1)), 2);
  }

  /** Whether a clock is patched into Sync, so the Time knob picks a clock ratio. */
  synced() { return this.isPatched('sync'); }

  protected onPatched(port: string, on: boolean) {
    const f = FLAGS[port];
    if (f) this.setDsp({ [f]: on ? 1 : 0 });
  }

  protected onOutputPatched(port: string, on: boolean) {
    if (port === 'outr') this.setDsp({ outROn: on ? 1 : 0 });
  }

  protected onDspReady() {
    const flags = Object.fromEntries(Object.entries(FLAGS).map(([p, f]) => [f, this.isPatched(p) ? 1 : 0]));
    this.setDsp({ ...flags, outROn: this.isOutputPatched('outr') ? 1 : 0 });
  }
}

/** The four modes as a row of buttons. */
function ModePicker() {
  const { mod, spec, a } = usePanel();
  const current = Math.round(mod.params.mode ?? 0);
  return (
    <div className="models ddlmodes" role="radiogroup" aria-label="DDL-2 mode">
      {MODES.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current} className={'model' + (i === current ? ' on' : '')}
          data-tip-title={`${spec.def.name} mode: ${name}`} data-tip={MODE_DOCS[i]}
          onClick={() => { a.begin(changedKnob(mod, 'mode')); a.setParam(mod.id, 'mode', i); }}>{name}</button>
      ))}
    </div>
  );
}

/** Shows the delay time, or the clock ratio while Sync is patched. */
function TimeDisplay() {
  const { mod } = usePanel();
  const audio = useAudio<DdlAudio>();
  const ref = useRef<HTMLDivElement>(null);
  const time = mod.params.time ?? 0;
  useRaf(() => {
    const el = ref.current;
    if (!el) return;
    const text = audio()?.synced() ? `SYNC ${ratio(time)}` : sec(freeTime(time));
    if (el.textContent !== text) el.textContent = text;
  });
  return <div className="ddlscreen" ref={ref} />;
}

function DdlPanel() {
  return <>
    <div className="ddltop"><ModePicker /><TimeDisplay /></div>
    <Knobs cols={3}><K p="time" size="lg" /><K p="fb" /><K p="mix" /></Knobs>
    <div className="ddlrow">
      <Knobs cols={4}><K p="tl" size="sm" /><K p="tr" size="sm" /><K p="fba" size="sm" /><K p="mixa" size="sm" /></Knobs>
      <div className="ddlbtns"><T p="fade" labels={['Tape', 'Fade']} /><T p="loop" className="tg ddlloop" labels={['Loop', 'Loop']} /></div>
    </div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="inl" /><J p="inr" /><J p="sync" /><J p="loop" /><J p="ret" /><J p="tl" /><J p="tr" /><J p="fb" /><J p="mix" /></Ins>
      <Outs cols={2}><J p="outl" out /><J p="outr" out /><J p="send" out /></Outs>
    </PortRow>
  </>;
}

const ddl: ModuleSpec = {
  def: {
    type: 'ddl', name: 'DDL-2', full: 'Dual clock-sync delay', hp: 22, color: moduleColor('ddl'),
    params: [
      param('time', 'Time', 0, 1, 0.64, { fmt: v => `${sec(freeTime(v))} (sync ${ratio(v)})` }),
      param('fb', 'Feedback', 0, 1.1, 0.4, { fmt: pct }),
      param('mix', 'Dry/Wet', 0, 1, 0.5, { fmt: pct }),
      param('tl', 'Time L CV', -1, 1, 0, { fmt: bip }),
      param('tr', 'Time R CV', -1, 1, 0, { fmt: bip }),
      param('fba', 'FB CV', -1, 1, 0, { fmt: bip }),
      param('mixa', 'Mix CV', -1, 1, 0, { fmt: bip }),
      param('mode', 'Mode', 0, 3, 0, { step: 1, fmt: v => MODES[Math.round(v)] ?? '' }),
      toggle('fade', 'Time mode'),
      toggle('loop', 'Loop'),
    ],
    inputs: [
      port('inl', 'In L'), port('inr', 'In R'), port('sync', 'Sync', 'gate'),
      port('tl', 'Time L', 'cv'), port('tr', 'Time R', 'cv'), port('loop', 'Loop', 'gate'),
      port('fb', 'FB', 'cv'), port('mix', 'Mix', 'cv'), port('ret', 'Return'),
    ],
    outputs: [port('outl', 'Out L'), port('outr', 'Out R'), port('send', 'Send')],
  },
  doc: {
    purpose: 'Two clock-synced delays for rhythmic echoes of up to ten seconds.',
    about: 'A dual digital delay of up to ten seconds that can follow a clock, after Alright Devices’ Chronoblob2. Its two delay lines work in four modes: Dual, Ping-pong, Single (with a send/return feedback loop for patching a filter or wavefolder into the repeats) and Cascade. Time, Feedback and Dry/Wet have CV inputs with attenuverters, time changes either glide like tape or crossfade cleanly, and Loop freezes what is in the delay and repeats it forever.',
    params: {
      time: 'Delay time, from 1 ms to 10 s. With a clock in Sync it instead picks a ratio of the clock period, from ×8 (eight echoes per clock) to ÷8 (one echo every eight clocks).',
      fb: 'How much of each echo is fed back: more repeats as you turn it up. Above 100% the repeats grow until they saturate.',
      mix: 'Balance between the dry input and the echoes.',
      tl: 'How much Time CV L moves the left (main) delay time. With nothing patched there it offsets the left time from the Time knob instead.',
      tr: 'How much Time CV R moves the right (second) delay time. With nothing patched there it follows Time CV L, so this knob can set the right side apart from the left.',
      fba: 'How much the FB CV input changes the feedback.',
      mixa: 'How much the Mix CV input changes the dry/wet balance.',
      mode: 'Dual, Ping-pong, Single or Cascade: see the mode buttons’ tooltips.',
      fade: 'Tape: changing the time glides the playback head, bending the pitch of the echoes like a tape delay. Fade: changing the time crossfades to the new time, with no pitch change.',
      loop: 'Infinite loop: shuts the inputs off and holds the feedback at 100%, so whatever is in the delay repeats until you release it.',
    },
    inputs: {
      inl: 'Left (or mono) audio input.',
      inr: 'Right audio input. In Dual mode it is normalled to In L; in Ping-pong an empty In R means sound enters on the left only; in Single and Cascade both inputs are summed.',
      sync: 'Clock input: patch a clock (for example SEQ-3x8’s Clk out) and the Time knob picks a ratio of its period, so the echoes stay in time.',
      tl: 'Time CV for the left (main) delay, scaled by its attenuverter. Normalled to +5 V while empty.',
      tr: 'Time CV for the right (second) delay, scaled by its attenuverter. Normalled to Time CV L while empty.',
      loop: 'Gate input: the infinite loop is on while the gate is high (or while the Loop button is lit).',
      fb: 'Feedback CV, scaled by its attenuverter.',
      mix: 'Dry/wet CV, scaled by its attenuverter.',
      ret: 'Return of the feedback loop in Single and Cascade modes. While patched, the repeats come back through whatever is patched between Send and Return.',
    },
    outputs: {
      outl: 'Left output. In Dual and Ping-pong with Out R empty, it carries both delays mixed.',
      outr: 'Right output. In Cascade it carries the second delay.',
      send: 'The delayed signal, in Single and Cascade modes, for patching through a filter or other module back into Return.',
    },
    usage: [
      'Patch a sound into In L, and Out L and Out R into AUDIO L and R (or Out L alone for a mono mix of both sides).',
      'Set Time, then raise Feedback for more repeats and Dry/Wet for more echo.',
      'Patch a clock into Sync for echoes in time with a sequence; Time then picks ×1, ×2, ÷2 and so on.',
      'For filtered repeats choose Single, patch Send into a VCF and the VCF back into Return.',
    ],
    tips: [
      'Patch a slow LFO into Time L in Tape mode for chorus and warble; switch to Fade for clean jumps between times.',
      'Turn Time CV R a little with nothing patched to it to spread the two sides apart in Dual or Ping-pong.',
      'Press Loop to freeze a phrase, then sweep Time in Tape mode to play it back faster or slower.',
    ],
    extra: { modes: { label: 'Modes', text: MODE_DOCS.join(' ') } },
  },
  audio: DdlAudio,
  Panel: DdlPanel,
};

export default ddl;
