// The panel of SAMPLER (modules/sampler.ts).
import { useRef, useState } from 'react';
import { listSamples } from '../../audio/samples';
import { MAX_TAKE } from '../../audio/micRecorder';
import { clamp } from '../../core/params';
import { usePanel, useAudio, useVoices } from '../context';
import { Grow, Ins, J, K, Outs, T, prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import { useMicTrouble } from '../micPermission';
import { drawPlaying } from '../playLines';
import { SamplePicker } from '../samples/samplePicker';
import { rackScale } from '../zoom';
import { changedKnob } from '../../core/undoLabels';
import type { Status, SamplerAudio } from '../../modules/sampler';
import { colors } from '../themes';
import { faded } from '../../core/themes';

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
  const audio = useAudio<SamplerAudio>(), voices = useVoices<SamplerAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  const cache = useRef<Peaks | null>(null);
  const grab = useRef<Mark | null>(null); // marker being dragged
  const hot = useRef<Mark | null>(null); // marker a drag would move, highlighted on hover
  const X = spec.doc.extra!.wave;

  useRaf(() => {
    const c = prepareCanvas(cv.current), m = audio();
    if (!c || !m) return;
    const { g, W, H } = c;
    g.fillStyle = colors().screenSoft;
    g.fillRect(0, 0, W, H);
    const b = m.buffer();
    if (!b) {
      g.fillStyle = colors().screenDim;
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
    g.fillStyle = faded(colors().screenShade, .68);
    g.fillRect(0, 0, s, H);
    g.fillRect(e, 0, W - e, H);
    const lit = grab.current ?? hot.current;
    for (const id of ['start', 'end'] as const) {
      const x = Math.round(P[id] * W), on = lit === id;
      g.fillStyle = on ? colors().trace : colors().screenBright;
      g.fillRect(x - (on ? 1 : 0.75), 0, on ? 2 : 1.5, H);
      g.beginPath();
      g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, 7);
      g.fill();
    }
    drawPlaying(g, voices().flatMap(v => v.playing()), W, H, [s, e]);
    g.font = '600 11px "Barlow Condensed", sans-serif';
    g.textAlign = 'left';
    g.fillStyle = colors().screenInk;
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
  const X = spec.doc.extra!.rec, trouble = useMicTrouble();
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
    <button className={'tg rec' + (state === 'rec' ? ' on' : '')} disabled={!!trouble && state === 'idle'} data-tip={trouble ?? X.text} data-tip-title={X.label} onClick={press}
      aria-label={state === 'rec' ? 'Stop recording' : 'Record from the microphone'}>
      <span className="sled" ref={led} />
      {/* While recording, the time is written straight into its own element each frame; React only fills it once */}
      {state === 'rec' ? <span key="time" ref={label}>Stop</span> : <span key="label">{state === 'asking' ? 'Wait…' : 'Rec'}</span>}
    </button>
  );
}

/** Sample picker, Load file and Record buttons, and a line for Record's messages. */
function SampleRow() {
  const { mod, spec, a } = usePanel();
  const X = spec.doc.extra!;
  const [note, setNote] = useState('');
  return (<>
    <div className="smprow">
      <SamplePicker value={mod.sample ?? ''} empty="No sample" onChoose={id => a.setSample(mod.id, id)} onNone={() => a.setSample(mod.id, '')} />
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
  const audio = useAudio<SamplerAudio>(), voices = useVoices<SamplerAudio>();
  const led = useRef<HTMLSpanElement>(null);
  const holding = useRef(false);
  const X = spec.doc.extra!.play;
  useRaf(() => led.current?.classList.toggle('lit', voices().some(v => v.playing().length > 0)));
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

/** The panel of SAMPLER. */
export default function SamplerPanel() {
  const { mod, a } = usePanel();
  const [over, setOver] = useState(false);
  return (
    <div className={'smp' + (over ? ' drop' : '')}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) a.loadSample(mod.id, f); }}>
      <Waveform />
      <SampleRow />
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
