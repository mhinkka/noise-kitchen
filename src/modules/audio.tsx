// AUDIO: stereo output to the speakers, with level meters.
import { useCallback, useRef, useState } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { Recorder } from '../audio/Recorder';
import { extension, FORMATS, loadRecSettings, type RecFormat, type RecSettings } from '../audio/recordSettings';
import { RecordSettings } from '../ui/recordSettings';
import { clamp, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { prepareDownloads, saveFile } from '../ui/download';
import { Grow, Ins, J, K, Knobs } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** Input gain: brings ±5 V audio down to ±1 for the speakers. */
const IN_GAIN = 0.2;
/** Meter range in decibels below full scale. */
const METER_DB = 48;

/** Audio output. Public so its panel can read the meters. */
export class AudioOutAudio extends AudioModule {
  private readonly volume: GainNode;
  /** Copies of each input into the opposite channel, open only while that channel's own input is empty. */
  private readonly normals: Record<'l' | 'r', GainNode>;
  private readonly meters: AnalyserNode[];
  private readonly buf = new Float32Array(1024);
  private recorder: Recorder | null = null;

  /**
   * Creates the L and R inputs, the volume stage and a meter per channel. Each input feeds its own
   * channel and, while the other input is empty, the other channel too, so one cable plays in mono.
   */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const m = this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: 2 }));
    const l = this.input('l'), r = this.input('r');
    l.connect(this.gain(IN_GAIN)).connect(m, 0, 0);
    r.connect(this.gain(IN_GAIN)).connect(m, 0, 1);
    this.normals = { r: this.gain(IN_GAIN), l: this.gain(IN_GAIN) }; // keyed by the channel they fill
    l.connect(this.normals.r).connect(m, 0, 1);
    r.connect(this.normals.l).connect(m, 0, 0);
    this.volume = this.gain(0.6);
    m.connect(this.volume).connect(host.speakers);
    const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    this.volume.connect(split);
    this.meters = [0, 1].map(i => this.analyser(split, this.buf.length, i));
  }

  /** Peak level of a channel (0 = left, 1 = right) over the last few milliseconds, 0–1 on a decibel scale. */
  meter(channel: number) {
    this.meters[channel].getFloatTimeDomainData(this.buf);
    let pk = 0;
    for (const v of this.buf) pk = Math.max(pk, Math.abs(v));
    return clamp((20 * Math.log10(pk + 1e-6) + METER_DB) / METER_DB, 0, 1);
  }

  /**
   * Starts recording what this module plays, after Volume, with the given settings. Returns why it
   * cannot, or null once it has started.
   */
  startRecording(s: RecSettings) {
    if (this.recorder) return null;
    const problem = Recorder.problem(s, this.ctx.sampleRate);
    if (problem) return problem;
    this.recorder = new Recorder(this.ctx, this.volume, this.host.silentSink, s);
    return null;
  }

  /** Ends the recording and returns the file, or null if none was running or nothing sounded. */
  stopRecording() {
    const r = this.recorder;
    this.recorder = null;
    return r ? r.stop() : null;
  }

  /** Seconds recorded so far, −1 while not recording, or −2 while waiting for the first sound. */
  recordedSeconds() { return !this.recorder ? -1 : this.recorder.isWaiting() ? -2 : this.recorder.seconds(); }

  /** Drops a recording still running, along with every node. */
  destroy() { this.stopRecording(); super.destroy(); }

  protected onParam(_k: string, v: number) { this.smooth(this.volume.gain, v); }

  /** A patched input takes over its own channel, closing the copy of the other input there. */
  protected onPatched(port: string, on: boolean) {
    if (port === 'l' || port === 'r') this.smooth(this.normals[port].gain, on ? 0 : IN_GAIN);
  }
}

/** A file name for a recording made now, such as noise-kitchen-2026-12-17-153000.mp3. */
function recordingName(prefix: string, format: RecFormat) {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${extension(format)}`;
}

/** m:ss for a number of seconds. */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Short name of the format the next recording uses, e.g. "MP3 192" or "WAV 24". */
function formatTag(s: RecSettings) {
  return s.format === 'mp3' ? `MP3 ${s.kbps}` : FORMATS.find(f => f.id === s.format)!.label.replace(', ', ' ').replace('-bit', '').replace(' float', 'f');
}

/** Record button and its settings: records what AUDIO plays and saves the file when stopped. */
function RecordButton() {
  const { a, spec } = usePanel();
  const audio = useAudio<AudioOutAudio>();
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tag, setTag] = useState(() => formatTag(loadRecSettings()));
  /** The settings of the recording running now. */
  const running = useRef<RecSettings | null>(null);
  const time = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const s = audio()?.recordedSeconds() ?? -1;
    if (time.current) time.current.textContent = s >= 0 ? clock(s) : s === -2 ? 'wait' : '';
  });
  const start = () => {
    a.engine.resume();
    prepareDownloads();
    const s = loadRecSettings();
    const m = audio();
    const problem = m ? m.startRecording(s) : 'The audio output is not running.';
    if (problem) { setNote(problem); return; }
    running.current = s;
    setRecording(true);
    setNote('');
  };
  const stop = async () => {
    setRecording(false);
    const file = audio()?.stopRecording();
    const s = running.current;
    running.current = null;
    if (!s) return;
    if (!file) { setNote('Nothing was saved: no sound came.'); return; }
    const name = recordingName(s.prefix, s.format);
    try { await saveFile(name, file); setNote(`Saved ${name}`); }
    catch { setNote('The download was blocked or declined.'); }
  };
  const closeSettings = useCallback(() => { setSettingsOpen(false); setTag(formatTag(loadRecSettings())); }, []);
  return <>
    <div className="recrow">
      <button className={'tg rec' + (recording ? ' on' : '')} aria-pressed={recording}
        data-tip-title="AUDIO Record" data-tip={spec.doc.extra?.rec.text} onClick={recording ? stop : start}>
        <span className="recled" />{recording ? 'Stop' : 'Rec'}<span className="rectime" ref={time} />
      </button>
      <button className="recgear" aria-label="Recording settings" data-tip-title="Recording settings" data-tip={spec.doc.extra?.recset.text}
        onClick={() => setSettingsOpen(true)}>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6.6 1h2.8l.4 2 1.3.7 1.9-.8 1.4 2.4-1.5 1.4v1.5l1.5 1.4-1.4 2.4-1.9-.8-1.3.7-.4 2H6.6l-.4-2-1.3-.7-1.9.8L1.6 10l1.5-1.4V7.1L1.6 5.7 3 3.3l1.9.8 1.3-.7zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z" /></svg>
      </button>
    </div>
    <div className="recnote" title={note || undefined}>{note || tag}</div>
    {settingsOpen && <RecordSettings sampleRate={a.engine.ctx.sampleRate} recording={recording} onClose={closeSettings} />}
  </>;
}

function AudioPanel() {
  const audio = useAudio<AudioOutAudio>();
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const m = audio();
    if (m) bars.current.forEach((el, i) => { if (el) el.style.height = m.meter(i) * 100 + '%'; });
  });
  return <>
    <Knobs cols={1}><K p="vol" size="lg" /></Knobs>
    <div className="vu">{[0, 1].map(i => <div key={i}><span ref={el => { bars.current[i] = el; }} /></div>)}</div>
    <RecordButton />
    <Grow />
    <Ins><J p="l" /><J p="r" /></Ins>
  </>;
}

const audio: ModuleSpec = {
  def: {
    type: 'audio', name: 'AUDIO', full: 'Audio out', hp: 8, color: moduleColor('audio'),
    params: [param('vol', 'Volume', 0, 1, 0.6, { norand: true })],
    inputs: [port('l', 'L'), port('r', 'R')],
    outputs: [],
  },
  doc: {
    purpose: 'Sends sound to your speakers, and records it to a file.',
    about: 'The output to your speakers. Everything you want to hear must end up here. A limiter protects your ears from sudden loud peaks.',
    params: { vol: 'Master volume.' },
    inputs: {
      l: 'Left channel. If R is empty, this signal plays on both sides.',
      r: 'Right channel. If L is empty, this signal plays on both sides.',
    },
    outputs: {},
    usage: [
      'For mono, patch the last module of your chain, usually a VCA or DELAY, into either L or R: it plays on both speakers.',
      'For stereo, patch one signal into L and another into R. Each then plays only on its own side.',
      'The two meters show the left and right level. If they stay empty, check the patch and press the Audio button in the header.',
    ],
    tips: [
      'Browsers start audio only after you click or press a key on the page.',
      'Press Rec before you start playing and Stop after the last tail has died away: the recording is exactly what you hear, at the Volume setting.',
      'For editing in another program, choose WAV in the recording settings: it keeps every detail. 32-bit float WAV even keeps peaks above full scale, so you can turn them down later.',
    ],
    extra: {
      rec: { label: 'Rec / Stop', text: 'Records everything this module plays, after Volume, while you play and turn knobs. Press Stop to save the file. The time recorded shows on the button, and the format of the next recording below it. By default it is a stereo MP3 at 192 kbit/s, about 1.4 MB a minute.' },
      recset: { label: 'Settings (gear)', text: 'Opens the recording settings: MP3 or lossless WAV (16-bit, 24-bit or 32-bit float), the MP3 bit rate (96–320 kbit/s), stereo or mono, waiting for the first sound before recording, and the start of the file name. They are kept in this browser and apply to the next recording.' },
    },
  },
  audio: AudioOutAudio,
  Panel: AudioPanel,
};

export default audio;
