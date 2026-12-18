// AUDIO: stereo output to the speakers, with level meters.
import { useRef, useState } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { Mp3Recorder } from '../audio/Mp3Recorder';
import { clamp, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { prepareDownloads, saveFile } from '../ui/download';
import { Grow, Ins, J, K, Knobs } from '../ui/controls';
import { useRaf } from '../ui/hooks';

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
  private recorder: Mp3Recorder | null = null;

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
   * Starts recording what this module plays, after Volume, to MP3. Returns false where MP3 cannot
   * store the audio's sample rate.
   */
  startRecording() {
    if (this.recorder) return true;
    if (!Mp3Recorder.supports(this.ctx.sampleRate)) return false;
    this.recorder = new Mp3Recorder(this.ctx, this.volume, this.host.silentSink);
    return true;
  }

  /** Ends the recording and returns the MP3, or null if none was running. */
  stopRecording() {
    const r = this.recorder;
    this.recorder = null;
    return r ? r.stop() : null;
  }

  /** Seconds recorded so far, or −1 while not recording. */
  recordedSeconds() { return this.recorder ? this.recorder.seconds() : -1; }

  /** Drops a recording still running, along with every node. */
  destroy() { this.stopRecording(); super.destroy(); }

  protected onParam(_k: string, v: number) { this.smooth(this.volume.gain, v); }

  /** A patched input takes over its own channel, closing the copy of the other input there. */
  protected onPatched(port: string, on: boolean) {
    if (port === 'l' || port === 'r') this.smooth(this.normals[port].gain, on ? 0 : IN_GAIN);
  }
}

/** A file name for a recording made now, such as noise-kitchen-2026-12-17-153000.mp3. */
function recordingName() {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `noise-kitchen-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.mp3`;
}

/** m:ss for a number of seconds. */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Record button: records what AUDIO plays to an MP3 and saves it when stopped. */
function RecordButton() {
  const { a, spec } = usePanel();
  const audio = useAudio<AudioOutAudio>();
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState('');
  const time = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const s = audio()?.recordedSeconds() ?? -1;
    if (time.current) time.current.textContent = s >= 0 ? clock(s) : '';
  });
  const start = () => {
    a.engine.resume();
    prepareDownloads();
    if (audio()?.startRecording()) { setRecording(true); setNote(''); }
    else setNote(`MP3 cannot store ${a.engine.ctx.sampleRate} Hz audio.`);
  };
  const stop = async () => {
    setRecording(false);
    const mp3 = audio()?.stopRecording();
    if (!mp3) return;
    const name = recordingName();
    try { await saveFile(name, mp3); setNote(`Saved ${name}`); }
    catch { setNote('The download was blocked or declined.'); }
  };
  return <>
    <button className={'tg rec' + (recording ? ' on' : '')} aria-pressed={recording}
      data-tip-title="AUDIO Record" data-tip={spec.doc.extra?.rec.text} onClick={recording ? stop : start}>
      <span className="recled" />{recording ? 'Stop' : 'Rec'}<span className="rectime" ref={time} />
    </button>
    {note && <div className="recnote" title={note}>{note}</div>}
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
    type: 'audio', name: 'AUDIO', full: 'Audio out', hp: 8, color: '#c9c9c9',
    params: [param('vol', 'Volume', 0, 1, 0.6)],
    inputs: [port('l', 'L'), port('r', 'R')],
    outputs: [],
  },
  doc: {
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
    ],
    extra: {
      rec: { label: 'Rec / Stop', text: 'Records everything this module plays, after Volume, while you play and turn knobs. Press Stop to save it as a stereo MP3 file (192 kbit/s, about 1.4 MB a minute). The time recorded shows on the button.' },
    },
  },
  audio: AudioOutAudio,
  Panel: AudioPanel,
};

export default audio;
