// SAMPLER: plays a built-in, uploaded or recorded audio sample, with pitch tracking, trimming, looping and reverse.
import { useRef, useState, useSyncExternalStore } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { getBuffer, listSamples, onSamplesChanged, storedSample } from '../audio/samples';
import { MAX_TAKE, MicRecorder } from '../audio/micRecorder';
import { clamp, param, port, sec, toggle } from '../core/params';
import type { ModuleSpec, ModuleState } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, Ins, J, K, Outs, T, prepareCanvas } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { rackScale } from '../ui/zoom';
import { moduleColor } from '../core/moduleGroups';
import { sampleGroups } from '../core/sampleChoice';
import { changedKnob } from '../core/undoLabels';

/** Shortest playable window, in seconds. */
const MIN_WINDOW = 0.005;
/** Fade-in that avoids a click at the start of every note, in seconds. */
const FADE_IN = 0.003;
/** Output level at full Level, in volts. */
const OUT_V = 5;

type Status = 'empty' | 'loading' | 'ready' | 'missing';
/** A sounding note. The play position is tracked in JS (by integrating the playback rate) for the playhead line. */
interface Voice { src: AudioBufferSourceNode; amp: GainNode; at: number; pos: number; s: number; e: number; loop: boolean }

/** Sampler audio. Public so its panel can draw the waveform and play it. */
export class SamplerAudio extends AudioModule {
  private readonly out: GainNode;
  private readonly voct: GainNode;
  private readonly voctIn: AnalyserNode;
  private readonly probe = new Float32Array(1);
  private sampleId = '';
  private buf: AudioBuffer | null = null;
  private reversed: AudioBuffer | null = null;
  private voice: Voice | null = null;
  private state: Status = 'empty';
  /** A take being recorded from the microphone, or null. */
  private mic: MicRecorder | null = null;
  /** Counts Record presses, so a microphone that opens after the take was abandoned is closed again. */
  private takes = 0;

  /** Creates the Gate and V/Oct inputs and the audio output. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.voct = this.gain(1200); // V/Oct → detune of whichever voice is playing
    const vin = this.input('voct');
    vin.connect(this.voct);
    this.voctIn = this.analyser(vin, 32);
    this.out = this.output('out', this.gain(OUT_V * 0.8));
    this.gateInput('gate', (on, t) => (on ? this.start(t) : this.release(t)));
  }

  /** Applies parameter changes and loads the sample the patch names. */
  update(state: ModuleState) {
    super.update(state);
    this.setSample(state.sample ?? '');
  }

  /** Whether the sample is still loading, ready, missing, or none is chosen. */
  status(): Status { return this.state; }

  /** The sample as it plays (reversed when Reverse is on), or null while there is none. */
  buffer() {
    if (!this.buf || this.params.rev < 0.5) return this.buf;
    return (this.reversed ??= reverse(this.buf));
  }

  /** Whether a note is sounding. */
  playing() { return this.voice !== null; }

  /**
   * Where the sounding note is in the buffer, as a share (0–1) of its length, or null when none plays.
   * Advances by the playback rate (Pitch and V/Oct) since the last call, wrapping inside the loop.
   */
  position(): number | null {
    const v = this.voice, b = this.buffer();
    if (!v || !b) return null;
    const now = this.ctx.currentTime;
    if (now <= v.at) return v.pos / b.duration;
    this.voctIn.getFloatTimeDomainData(this.probe);
    const rate = 2 ** (this.params.pitch / 12 + (this.probe[0] || 0));
    v.pos += (now - v.at) * rate;
    v.at = now;
    if (v.loop && v.pos >= v.e) v.pos = v.s + ((v.pos - v.s) % (v.e - v.s));
    return Math.min(v.pos, v.e) / b.duration;
  }

  /** Stops any note, and drops a take being recorded, before the module is removed. */
  destroy() { this.cancelRecording(); this.stopVoice(this.ctx.currentTime, 0.01); super.destroy(); }

  /** Recording a take: a restart of the audio would cut it off. */
  busy() { return this.mic !== null; }

  /** Opens the microphone and starts a take. Rejects with an Error saying why it could not. */
  async startRecording() {
    this.cancelRecording();
    const n = this.takes, mic = await MicRecorder.open(this.ctx, this.host.silentSink);
    if (n !== this.takes) { mic.cancel(); return; } // abandoned while the browser asked for the microphone
    this.mic = mic;
  }

  /** The take being recorded, for its length and level, or null. */
  recording() { return this.mic; }

  /** Ends the take and returns it as a WAV file, or null when it was silent or none was recording. */
  stopRecording(): Blob | null {
    const mic = this.mic;
    this.mic = null;
    this.takes++;
    return mic ? mic.stop() : null;
  }

  /** Throws away a take being recorded, or one still waiting for the microphone. */
  cancelRecording() {
    this.takes++;
    this.mic?.cancel();
    this.mic = null;
  }

  protected onParam(k: string, v: number) {
    if (k === 'level') this.smooth(this.out.gain, v * OUT_V);
    else if (k === 'pitch' && this.voice) this.smooth(this.voice.src.playbackRate, 2 ** (v / 12));
  }

  private setSample(id: string) {
    if (id === this.sampleId) return;
    this.sampleId = id;
    this.buf = this.reversed = null;
    this.stopVoice(this.ctx.currentTime, 0.01);
    if (!id) { this.state = 'empty'; return; }
    this.state = 'loading';
    this.host.track(getBuffer(this.ctx, id).then(b => {
      if (this.sampleId !== id) return; // another sample was chosen meanwhile
      this.buf = b;
      this.state = b ? 'ready' : 'missing';
    }));
  }

  /** Loads the sample again when it has come or gone. */
  samplesChanged(ids: ReadonlySet<string>) {
    const id = this.sampleId;
    // One just loaded for this module is ready already
    if (!ids.has(id) || (this.buf && storedSample(id))) return;
    this.sampleId = '';
    this.setSample(id);
  }

  /** Start and end of the playback window in seconds, never shorter than MIN_WINDOW. */
  private window(d: number) {
    const P = this.params;
    let s = Math.min(P.start, P.end) * d, e = Math.max(P.start, P.end) * d;
    if (e - s < MIN_WINDOW) { e = Math.min(d, s + MIN_WINDOW); s = Math.max(0, e - MIN_WINDOW); }
    return [s, e];
  }

  private start(t: number) {
    const b = this.buffer(), P = this.params;
    if (!b) return;
    this.stopVoice(t, 0.004);
    const [s, e] = this.window(b.duration);
    const src = new AudioBufferSourceNode(this.ctx, { buffer: b, playbackRate: 2 ** (P.pitch / 12) });
    const amp = new GainNode(this.ctx, { gain: 0 });
    this.voct.connect(src.detune);
    src.connect(amp).connect(this.out);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(1, t + FADE_IN);
    if (P.loop >= 0.5) { src.loop = true; src.loopStart = s; src.loopEnd = e; src.start(t, s); }
    else src.start(t, s, e - s);
    const v: Voice = { src, amp, at: t, pos: s, s, e, loop: P.loop >= 0.5 };
    this.voice = v;
    src.onended = () => {
      try { this.voct.disconnect(src.detune); } catch { /* gone */ }
      amp.disconnect();
      if (this.voice === v) this.voice = null;
    };
  }

  /** Gate off: fades out in Gate mode or when looping; a one-shot plays on to its end. */
  private release(t: number) {
    const P = this.params;
    if (this.voice && (P.mode >= 0.5 || P.loop >= 0.5)) this.stopVoice(t, Math.max(P.rel, MIN_WINDOW));
  }

  private stopVoice(t: number, rel: number) {
    const v = this.voice;
    if (!v) return;
    this.voice = null;
    v.amp.gain.cancelScheduledValues(t);
    v.amp.gain.setTargetAtTime(0, t, rel / 3);
    try { v.src.stop(t + rel * 2 + 0.01); } catch { /* already stopped */ }
  }
}

/** A copy of an audio buffer with every channel reversed. */
function reverse(b: AudioBuffer) {
  const r = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice().reverse(), c);
  return r;
}

// ── Panel ──────────────────────────────────────────────────────────

type Mark = 'start' | 'end';
interface Peaks { buf: AudioBuffer; w: number; lo: Float32Array; hi: Float32Array }

const STATUS_TEXT: Record<Status, string> = {
  empty: 'Choose a sample or drop a file here', loading: 'Loading…', missing: 'Sample missing: load the file again', ready: '',
};

/** Min/max of the first channel per pixel column, for drawing the waveform. */
function peaks(buf: AudioBuffer, w: number): Peaks {
  const d = buf.getChannelData(0), lo = new Float32Array(w), hi = new Float32Array(w), per = d.length / w;
  for (let x = 0; x < w; x++) {
    let mn = 1, mx = -1;
    const s0 = Math.floor(x * per), s1 = Math.min(d.length, Math.floor((x + 1) * per)), st = Math.max(1, Math.floor((s1 - s0) / 300));
    for (let i = s0; i < s1; i += st) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    lo[x] = mn; hi[x] = mx;
  }
  return { buf, w, lo, hi };
}

/** The marker a drag at position f (0–1) should move: the nearer one, or on a tie the one on f's side. */
function nearestMark(f: number, start: number, end: number): Mark {
  const ds = Math.abs(f - start), de = Math.abs(f - end);
  if (ds !== de) return ds < de ? 'start' : 'end';
  return (f > start) === (end >= start) ? 'end' : 'start';
}

/** Waveform display with draggable Start and End markers. */
function Waveform() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<SamplerAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  const cache = useRef<Peaks | null>(null);
  const grab = useRef<Mark | null>(null); // marker being dragged
  const hot = useRef<Mark | null>(null); // marker a drag would move, highlighted on hover
  const X = spec.doc.extra!.wave;

  useRaf(() => {
    const c = prepareCanvas(cv.current), m = audio();
    if (!c || !m) return;
    const { g, W, H } = c;
    g.fillStyle = '#11151a';
    g.fillRect(0, 0, W, H);
    const b = m.buffer();
    if (!b) {
      g.fillStyle = '#8b96a3';
      g.font = '600 12px "Barlow Condensed", sans-serif';
      g.textAlign = 'center';
      g.fillText(STATUS_TEXT[m.status()], W / 2, H / 2 + 4);
      return;
    }
    if (cache.current?.buf !== b || cache.current.w !== W) cache.current = peaks(b, W);
    const k = cache.current;
    g.fillStyle = spec.def.color;
    for (let x = 0; x < W; x++) g.fillRect(x, H / 2 - k.hi[x] * (H / 2 - 3), 1, Math.max(1, (k.hi[x] - k.lo[x]) * (H / 2 - 3)));
    const P = mod.params, s = Math.min(P.start, P.end) * W, e = Math.max(P.start, P.end) * W;
    g.fillStyle = 'rgba(8,10,12,.68)';
    g.fillRect(0, 0, s, H);
    g.fillRect(e, 0, W - e, H);
    const lit = grab.current ?? hot.current;
    for (const id of ['start', 'end'] as const) {
      const x = Math.round(P[id] * W), on = lit === id;
      g.fillStyle = on ? '#ffd54a' : '#fff';
      g.fillRect(x - (on ? 1 : 0.75), 0, on ? 2 : 1.5, H);
      g.beginPath();
      g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, 7);
      g.fill();
    }
    const at = m.position();
    if (at !== null) {
      const x = Math.round(at * W);
      g.fillStyle = '#7dff7a';
      g.fillRect(x - 0.75, 0, 1.5, H);
    }
    g.font = '600 11px "Barlow Condensed", sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#c9d2dc';
    g.fillText(`${b.duration.toFixed(2)} s${P.loop >= 0.5 ? ' · loop' : ''}${P.rev >= 0.5 ? ' · reversed' : ''}`, 4, 12);
  });

  const frac = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect(), z = rackScale(c);
    return clamp(((e.clientX - r.left) / z - c.clientLeft) / c.clientWidth, 0, 1);
  };
  const nearest = (f: number) => nearestMark(f, mod.params.start, mod.params.end);
  const hasSample = () => !!audio()?.buffer();
  const move = (k: Mark, f: number) => a.setParam(mod.id, k, Math.round(f * 10000) / 10000);
  const drop = () => { grab.current = null; };

  return (
    <canvas ref={cv} className="wave" data-tip={X.text} data-tip-title={X.label}
      onPointerDown={e => {
        if (e.button !== 0 || !hasSample()) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const f = frac(e), k = nearest(f);
        grab.current = k;
        a.begin(changedKnob(mod, k));
        move(k, f);
      }}
      onPointerMove={e => {
        if (grab.current) move(grab.current, frac(e));
        else hot.current = hasSample() ? nearest(frac(e)) : null;
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onPointerLeave={() => { hot.current = null; }} />
  );
}

/** The name for a new recording: Recording 1, 2… after the highest one there is. */
function nextRecordingName() {
  const n = listSamples().reduce((m, x) => Math.max(m, Number(/^Recording (\d+)$/.exec(x.name)?.[1] ?? 0)), 0);
  return `Recording ${n + 1}`;
}

/**
 * Record button: records the microphone into a new sample, which the module then plays. Press to
 * start, press again to stop (it stops by itself after MAX_TAKE seconds). Shows the time and a level
 * light while recording, and below, why it could not start.
 */
function RecordButton({ onNote }: { onNote(text: string): void }) {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<SamplerAudio>();
  const [state, setState] = useState<'idle' | 'asking' | 'rec'>('idle');
  const label = useRef<HTMLSpanElement>(null), led = useRef<HTMLSpanElement>(null);
  const X = spec.doc.extra!.rec;
  const finish = () => {
    setState('idle');
    const take = audio()?.stopRecording();
    if (!take) { onNote('Nothing was heard: the take was silent. Check the microphone and try again.'); return; }
    onNote('');
    a.loadSample(mod.id, new File([take], `${nextRecordingName()}.wav`, { type: 'audio/wav' }));
  };
  useRaf(() => {
    if (state !== 'rec') return;
    const mic = audio()?.recording();
    if (!mic) { setState('idle'); onNote('The recording was interrupted.'); return; } // the audio was restarted
    if (mic.full()) { finish(); return; }
    if (label.current) label.current.textContent = `Stop ${mic.seconds().toFixed(1)} s`;
    led.current?.classList.toggle('lit', mic.level() > 0.02);
  });
  const press = () => {
    const m = audio();
    if (!m) return;
    if (state === 'rec') { finish(); return; }
    if (state === 'asking') { m.cancelRecording(); setState('idle'); return; }
    a.engine.resume();
    setState('asking');
    onNote('Asking for the microphone…');
    m.startRecording().then(
      () => { if (m.recording()) { setState('rec'); onNote(`Recording. Press Stop when done (at most ${MAX_TAKE} s).`); } },
      (e: Error) => { setState('idle'); onNote(e.message); });
  };
  return (
    <button className={'tg rec' + (state === 'rec' ? ' on' : '')} data-tip={X.text} data-tip-title={X.label} onClick={press}
      aria-label={state === 'rec' ? 'Stop recording' : 'Record from the microphone'}>
      <span className="sled" ref={led} />
      {/* While recording, the time is written straight into its own element each frame; React only fills it once */}
      {state === 'rec' ? <span key="time" ref={label}>Stop</span> : <span key="label">{state === 'asking' ? 'Wait…' : 'Rec'}</span>}
    </button>
  );
}

/** The value of the last entry of the list, which opens the samples window. */
const MANAGE = '\u0000manage';

/** Sample picker, Load file and Record buttons, and a line for Record's messages. */
function SamplePicker() {
  const { mod, spec, a } = usePanel();
  const list = useSyncExternalStore(onSamplesChanged, listSamples);
  const X = spec.doc.extra!;
  const cur = mod.sample ?? '';
  const known = list.some(x => x.id === cur);
  const [note, setNote] = useState('');
  return (<>
    <div className="smprow">
      <select aria-label="Sample" value={cur} data-tip={X.sample.text} data-tip-title={X.sample.label}
        onChange={e => (e.target.value === MANAGE ? a.manageSamples(known ? cur : undefined) : a.setSample(mod.id, e.target.value))}>
        <option value="">No sample</option>
        {cur && !known && <option value={cur}>Missing sample</option>}
        {sampleGroups(list).map(g => <optgroup key={g.title} label={g.title}>{g.samples.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        <option value={MANAGE}>Manage samples…</option>
      </select>
      <label className="tg file" data-tip={X.file.text} data-tip-title={X.file.label}>Load file
        <input type="file" accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff,.m4a" onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) a.loadSample(mod.id, f);
        }} />
      </label>
      <RecordButton onNote={setNote} />
    </div>
    {note && <p className="hint smpnote" role="status">{note}</p>}
  </>);
}

/** Hold-to-play button with a light that shows when a note sounds. */
function PlayButton() {
  const { spec, a } = usePanel();
  const audio = useAudio<SamplerAudio>();
  const led = useRef<HTMLSpanElement>(null);
  const holding = useRef(false);
  const X = spec.doc.extra!.play;
  useRaf(() => led.current?.classList.toggle('lit', !!audio()?.playing()));
  const play = (on: boolean) => {
    const m = audio();
    if (!m || holding.current === on) return;
    holding.current = on;
    a.engine.resume();
    m.receiveGate('gate', on, a.engine.ctx.currentTime);
  };
  const isKey = (e: React.KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <button className="tg play" data-tip={X.text} data-tip-title={X.label}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); play(true); }}
      onPointerUp={() => play(false)} onPointerCancel={() => play(false)}
      onKeyDown={e => { if (isKey(e) && !e.repeat) { e.preventDefault(); play(true); } }}
      onKeyUp={e => { if (isKey(e)) play(false); }}>
      <span className="sled" ref={led} />Play
    </button>
  );
}

function SamplerPanel() {
  const { mod, a } = usePanel();
  const [over, setOver] = useState(false);
  return (
    <div className={'smp' + (over ? ' drop' : '')}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) a.loadSample(mod.id, f); }}>
      <Waveform />
      <SamplePicker />
      <div className="knobs" style={{ '--c': 5 } as React.CSSProperties}>
        <K p="pitch" size="sm" /><K p="start" size="sm" /><K p="end" size="sm" /><K p="rel" size="sm" /><K p="level" size="sm" />
      </div>
      <div className="tgs">
        <T p="loop" />
        <T p="mode" labels={['One-shot', 'Gate']} />
        <T p="rev" />
        <PlayButton />
      </div>
      <Grow />
      <div className="smpports"><Ins><J p="gate" /><J p="voct" /></Ins><Outs cols={1}><J p="out" out /></Outs></div>
    </div>
  );
}

const sampler: ModuleSpec = {
  def: {
    type: 'sampler', name: 'SAMPLER', full: 'Sample player', hp: 16, color: moduleColor('sampler'), poly: true,
    params: [
      param('pitch', 'Pitch', -24, 24, 0, { fmt: v => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' st' }),
      param('start', 'Start', 0, 1, 0),
      param('end', 'End', 0, 1, 1),
      param('rel', 'Release', 0.005, 3, 0.08, { exp: true, fmt: sec }),
      param('level', 'Level', 0, 1, 0.8),
      toggle('loop', 'Loop'),
      toggle('mode', 'Gate mode', 1),
      toggle('rev', 'Reverse'),
    ],
    inputs: [port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Plays recorded sounds, including your own samples.',
    about: 'A sample player. It plays a recorded sound (a built-in sample or an audio file you load) when its Gate goes high, at a pitch set by V/Oct, so one recording can be played across the keyboard. You choose which part of the sample plays, whether it loops, whether it stops when the key is released, and whether it plays backwards.',
    params: {
      pitch: 'Transposes the sample up to two octaves either way. It also changes playback speed, so a drum loop plays faster or slower. Built-in samples are tuned to C4.',
      start: 'Where playback begins, as a share of the sample. The waveform shades everything before it. You can also drag the marker in the waveform.',
      end: 'Where playback ends, or where a loop jumps back to Start. You can also drag the marker in the waveform.',
      rel: 'Fade-out time when the gate closes in Gate mode, or when a looping sample is released.',
      level: 'Output volume.',
      loop: 'When on, the part between Start and End repeats for as long as the gate is held, then fades out over Release.',
      mode: 'Gate: the sample stops (fading over Release) when the key is let go. One-shot: it always plays to the End point, even after a short trigger, which suits drums.',
      rev: 'Plays the sample backwards. The waveform flips to match, and Start and End count from its left edge.',
    },
    inputs: {
      gate: 'Starts the sample from Start on every rising gate. Takes the Gate output of KEYS or SEQ-8, or any signal: above 1 V counts as a gate, for example an LFO Sqr.',
      voct: 'Pitch control, 1 volt per octave, on top of the Pitch knob. Patch KEYS V/Oct here to play the sample chromatically.',
    },
    outputs: {
      out: 'The sample’s audio. Patch it into a VCF, a VCA, a DELAY or AUDIO L.',
    },
    usage: [
      'Pick a built-in sample from the list, or press Load file (or drop an audio file on the module) to use your own WAV, MP3, OGG or FLAC, up to 25 MB.',
      `Press Rec to record from the microphone, and press it again (Stop) when done: up to ${MAX_TAKE} seconds. The silence before and after is cut, the level is evened out, and the module plays the new sample at once.`,
      'Patch KEYS Gate into Gate and KEYS V/Oct into V/Oct, then Out into AUDIO L, and play.',
      'Press and hold Play to hear the sample without patching a gate.',
      'Trim the sound by dragging the Start and End markers in the waveform, or with the Start and End knobs. Turn on Loop for sustained sounds and choose Gate or One-shot for how it ends.',
    ],
    tips: [
      'Your loaded files and recordings are kept in this browser and go inside exported instrument files, so a shared instrument brings its samples with it.',
      'Record a note sung or played at C4 (middle C): V/Oct then plays it in tune across the keyboard.',
      'For a smooth sustained loop, pick Start and End points where the waveform looks alike.',
      'Patch SEQ-8 into Gate and V/Oct to play a sample as a sequence, as in the Kalimba sequence preset.',
    ],
    extra: {
      sample: { label: 'Sample', text: 'Chooses which sample plays: the built-in ones or any audio file loaded in this browser.' },
      file: { label: 'Load file', text: 'Loads an audio file from your computer (WAV, MP3, OGG or FLAC, up to 25 MB). You can also drop a file onto the module.' },
      play: { label: 'Play', text: 'Plays the sample for as long as you hold the button, as if a gate were patched in.' },
      rec: { label: 'Record', text: `Records from the microphone into a new sample (Recording 1, 2…), at most ${MAX_TAKE} seconds. Press again to stop. The silence at each end is cut and the level evened out. The first time, the browser asks to use the microphone.` },
      wave: { label: 'Waveform', text: 'The loaded sample. The bright part between the Start and End markers is what plays. Drag in the waveform to move the nearer marker; it lights up yellow before you click. A green line shows the position being played.' },
    },
  },
  audio: SamplerAudio,
  Panel: SamplerPanel,
};

export default sampler;
