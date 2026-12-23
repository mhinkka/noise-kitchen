// SAMPLER: plays a built-in, uploaded or recorded audio sample, with pitch tracking, trimming, looping and reverse.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { getBuffer, storedSample } from '../audio/samples';
import { MAX_TAKE, MicRecorder } from '../audio/micRecorder';
import { param, port, sec, toggle } from '../core/params';
import { PlayPlace, type PlayingNote } from '../core/playPlace';
import type { ModuleSpec, ModuleState } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** Shortest playable window, in seconds. */
const MIN_WINDOW = 0.005;
/** Fade-in that avoids a click at the start of every note, in seconds. */
const FADE_IN = 0.003;
/** Output level at full Level, in volts. */
const OUT_V = 5;

/** Whether there is a sample, and whether it can be played. */
export type Status = 'empty' | 'loading' | 'ready' | 'missing';
/** A note. place: where in buf it is, for showing it; e: where it ends there, in seconds. */
interface Voice { src: AudioBufferSourceNode; amp: GainNode; buf: AudioBuffer; place: PlayPlace; e: number }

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
  /** All notes that have not ended: the one played last, and those that fade. */
  private readonly live = new Set<Voice>();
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

  /** The notes heard now: none, one, or more while one fades as the next plays. */
  playing(): PlayingNote[] { return [...this.live].filter(v => v.place.heard(this.ctx.currentTime)).map(v => ({ at: () => this.position(v) })); }

  /** Where in the sample, as it is now, a note is. */
  private position(v: Voice): number | null {
    this.voctIn.getFloatTimeDomainData(this.probe);
    const at = v.place.at(this.ctx.currentTime, 2 ** (this.probe[0] || 0) * v.src.playbackRate.value);
    if (at === null) return null;
    const share = Math.min(at, v.e) / v.buf.duration;
    return v.buf === this.buffer() ? share : 1 - share; // Reverse was switched while it sounds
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
    const v: Voice = { src, amp, buf: b, place: new PlayPlace(t, s, P.loop >= 0.5 ? { from: s, to: e } : undefined), e };
    this.voice = v;
    this.live.add(v);
    src.onended = () => {
      try { this.voct.disconnect(src.detune); } catch { /* gone */ }
      amp.disconnect();
      this.live.delete(v);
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
    v.place.stops = t + rel * 2 + 0.01;
    try { v.src.stop(v.place.stops); } catch { /* already stopped */ }
  }
}

/** A copy of an audio buffer with every channel reversed. */
function reverse(b: AudioBuffer) {
  const r = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice().reverse(), c);
  return r;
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
      wave: { label: 'Waveform', text: 'The loaded sample. The bright part between the Start and End markers is what plays. Drag in the waveform to move the nearer marker; it lights up yellow before you click. A green line shows where each note plays; a loop too short to follow lights up green instead.' },
    },
  },
  audio: SamplerAudio,
};

export default sampler;
