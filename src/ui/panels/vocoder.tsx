// The panel of VOCODER (modules/vocoder.ts).
import { useRef } from 'react';
import { moduleColor } from '../../core/moduleGroups';
import type { VocoderAudio } from '../../modules/vocoder';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas, T } from '../controls';
import { useRaf } from '../hooks';

/** The quietest level a bar shows, in dB below a loud voice. */
const RANGE = 48;

/** A bar for each band of the voice, from low to high. */
function Bands() {
  const audio = useAudio<VocoderAudio>(), cv = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const d = prepareCanvas(cv.current), bands = audio()?.bands ?? [];
    if (!d) return;
    const { g, W, H } = d, w = W / Math.max(1, bands.length);
    g.clearRect(0, 0, W, H);
    g.fillStyle = moduleColor('vocoder');
    bands.forEach((v, i) => {
      const h = Math.max(0, Math.min(1, 1 + 20 * Math.log10(v / 2 + 1e-9) / RANGE)) * (H - 2);
      g.fillRect(i * w + 1, H - 1 - h, Math.max(1, w - 2), h + 1);
    });
  });
  return <canvas ref={cv} className="scope voc-bands" aria-label="How loud the voice is in each band now, from low to high" />;
}

/** The panel of VOCODER. */
export default function VocoderPanel() {
  return <>
    <Bands />
    <Knobs cols={3}><K p="bands" /><K p="shift" /><K p="hiss" /></Knobs>
    <Knobs cols={4}><K p="att" size="sm" /><K p="rel" size="sm" /><K p="mix" size="sm" /><K p="level" size="sm" /></Knobs>
    <T p="hold" />
    <Grow />
    <PortRow><Ins cols={3}><J p="voice" /><J p="carrier" /><J p="hold" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}
