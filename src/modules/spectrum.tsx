// SPECTRUM: shows how loud each pitch of a sound is, now or over the last seconds, and passes the sound on.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { LiveSpectrum, type LiveLevels } from '../ui/analysis/liveSpectrum';
import { useAudio, usePanel } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';

/** How many samples each of the two looks takes: the long one tells low notes apart, the short one is quick. */
const LONG = 16384, SHORT = 2048;
/** The level told as 0 dB, in volts: the loudest a normal signal is. */
const FULL = 5;
/**
 * What to add to the browser's figures: it divides by the number of samples and looks through a Blackman window, whose mean is 0.42, so that a
 * tone of amplitude 1 reads −13.6 dB.
 */
const CORRECTION = -20 * Math.log10(0.42 / 2) - 20 * Math.log10(FULL);

/** The sound of it: only listens. Public so that its panel can read the levels. */
export class SpectrumAudio extends AudioModule {
  private readonly looks: AnalyserNode[];
  private readonly read: LiveLevels[];

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const out = this.output('out', this.input('in'));
    this.looks = [LONG, SHORT].map(size => { const a = this.analyser(out, size); a.smoothingTimeConstant = 0; return a; });
    this.read = [LONG, SHORT].map(size => ({ size, db: new Float32Array(size / 2 + 1) }));
  }

  /** The levels now, of the long and the short look. The arrays are used again the next time. */
  levels(): readonly LiveLevels[] {
    this.looks.forEach((n, i) => {
      const { db } = this.read[i];
      n.getFloatFrequencyData(db);
      for (let k = 0; k < db.length; k++) db[k] = Number.isFinite(db[k]) ? db[k] + CORRECTION : -200;
      db[db.length - 1] = db[db.length - 2]; // the browser leaves out the last one
    });
    return this.read;
  }

  /** The time of the sound. */
  get time() { return this.ctx.currentTime; }
  get rate() { return this.ctx.sampleRate; }
}

function SpectrumPanel() {
  const { mod, a } = usePanel(), audio = useAudio<SpectrumAudio>(), cv = useRef<HTMLCanvasElement>(null), live = useRef<LiveSpectrum | null>(null);
  useRaf(() => {
    const c = prepareCanvas(cv.current), m = audio();
    if (!c || !m) return;
    const { g, W, H } = c, { range, past } = mod.params, view = (live.current ??= new LiveSpectrum(LONG, SHORT, m.rate)), [long, short] = m.levels();
    view.take(long, short, m.time, range);
    if (past) view.drawPicture(g, W, H);
    else {
      drawGrid(g, W, H, 10, 4);
      view.drawLine(g, W, H, range, a.cableColor(mod.id, 'in', false) ?? '#ffd54a');
    }
  });
  return <>
    <canvas ref={cv} className="scope spectrum" />
    <Knobs><T p="past" /><K p="range" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="in" /></Ins><Outs><J p="out" out /></Outs></PortRow>
  </>;
}

const spectrum: ModuleSpec = {
  def: {
    type: 'spectrum', name: 'SPECTRUM', full: 'Spectrum analyser', hp: 20, color: moduleColor('spectrum'),
    params: [toggle('past', 'Spectrogram'), param('range', 'Range', 40, 100, 70, { step: 1, fmt: v => `${Math.round(v)} dB` })],
    inputs: [port('in', 'In')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Shows how loud each pitch in a sound is, as a line or a running picture.',
    about: 'A spectrum analyser. Every sound is a mix of tones, and this shows them: low ones at the left, high ones at the right, and the louder the higher. A saw wave is a row of peaks, a filter a slope that cuts them off, noise a carpet. With **Spectrogram** on, the picture runs from right to left instead, with high tones at the top and loud ones bright, so that you see how the sound changed over the last seven seconds. An octave is as wide everywhere, and the notes named are the Cs.',
    params: {
      past: 'Off: a line of how loud each pitch is now. On: a picture that runs along with the sound, with time across, pitch upwards and loudness as brightness.',
      range: 'How quiet a tone still shows, in decibels below a full signal of ±5 V. A small range shows only what stands out.',
    },
    inputs: { in: 'The sound to look at. The line takes the colour of its cable.' },
    outputs: { out: 'The same sound, unchanged, so that it can sit in the middle of a patch.' },
    usage: [
      'Patch the output of a filter into In and go on from Out to AUDIO. Play a note, and turn the filter’s cutoff.',
      'Switch Spectrogram on to follow a sweep or an echo.',
    ],
    tips: [
      'It only listens: the sound is never changed.',
      'For the waveform instead of the pitches use SCOPE. For a sample, or whole bars of the song, use Analyse in their menus, which also names the notes.',
      'It draws as often as Live displays in Settings says. Switch those to fewer a second on a slow computer.',
    ],
  },
  audio: SpectrumAudio,
  Panel: SpectrumPanel,
};

export default spectrum;
