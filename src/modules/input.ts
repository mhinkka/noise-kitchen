// INPUT: sound from the computer's microphone or line input, and the recordings on its track, as two audio outputs.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { hasMicrophone, NO_MIC } from '../audio/micAccess';
import { micErrorText, openMicrophone } from '../audio/microphone';
import { param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** Volts at full scale: the same 5 V the AUDIO module plays at full volume. */
export const FULL = 5;

/** Audio input: a microphone or line input stream, split into left and right. Public so the panel can show its level and state. */
export class InputAudio extends AudioModule {
  private readonly outL: GainNode;
  private readonly outR: GainNode;
  private readonly meter: AnalyserNode;
  private readonly probe = new Float32Array(256);
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private upmix: GainNode | null = null;
  /** The recordings on the track, and what splits them. */
  private readonly recordings?: AudioNode;
  private readonly sides: ChannelSplitterNode;
  /** Counts start requests, so a late answer to an old one is ignored. */
  private ask = 0;
  /** A line for the panel: what the input is doing, or why it is not working. */
  status = 'Off. Press On to use the microphone or line input.';

  /** Creates the jacks, and starts listening if the module was saved switched on. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.outL = this.output('l', this.gain(0));
    this.outR = this.output('r', this.gain(0));
    this.sides = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    this.sides.connect(this.outL, 0);
    this.sides.connect(this.outR, 1);
    this.recordings = host.recordings?.();
    this.recordings?.connect(this.sides);
    const sum = this.gain(0.5);
    this.outL.connect(sum);
    this.outR.connect(sum);
    this.meter = this.analyser(sum, 256);
    this.setGain();
    if (params.on >= 0.5) void this.start();
  }

  /** The input's peak level now, in volts. */
  level() {
    this.meter.getFloatTimeDomainData(this.probe);
    let m = 0;
    for (const v of this.probe) m = Math.max(m, Math.abs(v));
    return m;
  }

  /** Whether a stream is connected now. */
  isLive() { return this.source !== null; }

  protected onParam(k: string) {
    if (k === 'gain') this.setGain();
    else if (k === 'on') void (this.params.on >= 0.5 ? this.start() : this.stop('Off. Press On to use the microphone or line input.'));
    else if (k === 'clean' && this.params.on >= 0.5) void this.start(); // the processing setting needs a new stream
  }

  destroy() {
    this.stop('');
    // Only this module's tap: the strip goes on gathering for the next one
    try { this.recordings?.disconnect(this.sides); } catch { /* already gone */ }
    super.destroy();
  }

  private setGain() {
    const g = this.params.gain * FULL;
    this.smooth(this.outL.gain, g);
    this.smooth(this.outR.gain, g);
  }

  /** Asks the browser for the default audio input and connects it. */
  private async start() {
    const n = ++this.ask;
    this.stop('Asking for the microphone…');
    if (!(this.ctx instanceof AudioContext)) { this.status = 'Silent in an exported file: the microphone only plays live.'; return; }
    if (!hasMicrophone()) { this.status = NO_MIC; return; }
    try {
      const stream = await openMicrophone(this.params.clean >= 0.5);
      if (n !== this.ask || this.params.on < 0.5) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      this.source = new MediaStreamAudioSourceNode(this.ctx as AudioContext, { mediaStream: stream });
      this.splitter = new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 });
      // Exactly two channels in front of the splitter: a mono stream is upmixed to both sides, whatever the device reports
      this.upmix = new GainNode(this.ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
      const track = stream.getAudioTracks()[0];
      this.source.connect(this.upmix).connect(this.splitter);
      this.splitter.connect(this.outL, 0);
      this.splitter.connect(this.outR, 1);
      this.status = `Listening: ${track?.label || 'audio input'}`;
      track?.addEventListener('ended', () => { if (this.stream === stream) this.stop('The input was disconnected. Press On twice to try again.'); });
    } catch (e) {
      if (n !== this.ask) return;
      this.status = micErrorText(e);
    }
  }

  /** Disconnects and releases the input, leaving a status line. */
  private stop(status: string) {
    try { this.splitter?.disconnect(); this.upmix?.disconnect(); this.source?.disconnect(); } catch { /* already gone */ }
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null; this.source = null; this.splitter = null; this.upmix = null;
    this.status = status;
  }
}

const input: ModuleSpec = {
  def: {
    type: 'input', name: 'INPUT', full: 'Audio input', hp: 8, color: moduleColor('input'),
    params: [
      toggle('on', 'On', 0, { noauto: true }),
      param('gain', 'Gain', 0, 4, 1, { fmt: v => '×' + v.toFixed(2) }),
      toggle('clean', 'Raw input', 1, { noauto: true }),
    ],
    inputs: [],
    outputs: [port('l', 'L', 'audio'), port('r', 'R', 'audio')],
  },
  doc: {
    purpose: 'Brings a microphone, a line input or the recordings on the track into the rack.',
    about: 'Brings outside sound into the rack: a microphone, or an instrument or mixer plugged into the computer’s line input or audio interface. Press On and allow the browser to use the microphone. A full-scale input gives ±5 V at Gain ×1, the same level as the other audio modules, so it can go straight into filters, effects, LOOPER, FOLLOW or a VCA. A mono input comes out of both L and R.',
    params: {
      on: 'Opens the default audio input. The recordings on the track come in whether it is on or not. The first time, the browser asks for permission. The setting is saved, so the input opens again when the instrument is loaded.',
      gain: 'Input level, ×0 to ×4. The light turns red when the signal reaches full scale.',
      clean: 'Raw passes the input untouched, best for instruments and line sources. Voice turns on the browser’s echo cancelling, noise suppression and automatic level, made for speech on a laptop microphone.',
    },
    inputs: {},
    outputs: {
      l: 'Left channel, or the whole input if it is mono.',
      r: 'Right channel, or a copy of the left one for a mono input.',
    },
    usage: [
      'Use headphones: with a microphone and speakers, the rack hears itself and can howl.',
      'Patch L into VCF In and an LFO into Cutoff to filter your voice or guitar.',
      'Patch L into FOLLOW: louder playing opens a filter or triggers an envelope on another voice.',
      'Patch L into LOOPER to loop what you sing or play.',
      'Put a recording on the track of the instrument: it comes in here while the song plays, as if it were sung or played into the microphone, and is heard only through what you patch. With nothing patched to L or R it is heard as it is.',
    ],
    tips: [
      'The browser chooses the input device: change the default microphone in the system or browser settings.',
      'Some embedded pages may not use the microphone. If the status line says access was refused, open the app in its own browser tab.',
    ],
  },
  audio: InputAudio,
};

export default input;
